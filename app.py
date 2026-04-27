"""
Face Recognition Attendance System
Dual-Role: Admin (register/manage) | User (self-register + mark attendance)
"""

import os, cv2, numpy as np, sqlite3, pickle, base64, csv, io, shutil
from datetime import datetime, date
from functools import wraps
from flask import (Flask, render_template, request, redirect, url_for,
                   session, jsonify, Response, flash)

try:
    import face_recognition
    FACE_RECOGNITION_AVAILABLE = True
except ImportError:
    FACE_RECOGNITION_AVAILABLE = False
    print("[WARN] face_recognition not installed. Using OpenCV Haar cascade fallback.")

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "smart-attendance-dual-2024")

BASE_DIR    = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(BASE_DIR, "dataset")
MODEL_DIR   = os.path.join(BASE_DIR, "model")
DB_PATH     = os.path.join(BASE_DIR, "instance", "database.db")

os.makedirs(DATASET_DIR, exist_ok=True)
os.makedirs(MODEL_DIR,   exist_ok=True)
os.makedirs(os.path.join(BASE_DIR, "instance"), exist_ok=True)

CASCADE_PATH = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
face_cascade = cv2.CascadeClassifier(CASCADE_PATH)

# ── DB ───────────────────────────────────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db(); c = conn.cursor()
    c.executescript("""
        CREATE TABLE IF NOT EXISTS admins (
            id       INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS users (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id          TEXT UNIQUE NOT NULL,
            name             TEXT NOT NULL,
            email            TEXT UNIQUE NOT NULL,
            password         TEXT NOT NULL,
            institution_type TEXT NOT NULL DEFAULT 'office',
            institution_name TEXT NOT NULL DEFAULT '',
            department       TEXT NOT NULL DEFAULT '',
            registered_at    DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS attendance (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    TEXT NOT NULL,
            name       TEXT NOT NULL,
            date       DATE NOT NULL,
            time       TIME NOT NULL,
            confidence REAL,
            UNIQUE(user_id, date)
        );
    """)
    c.execute("INSERT OR IGNORE INTO admins (username,password) VALUES (?,?)",
              ("admin","admin123"))
    conn.commit(); conn.close()

# ── Auth decorators ───────────────────────────────────────────────────────────
def admin_required(f):
    @wraps(f)
    def dec(*a, **kw):
        if session.get("role") != "admin":
            flash("Admin login required.", "error")
            return redirect(url_for("login"))
        return f(*a, **kw)
    return dec

def user_required(f):
    @wraps(f)
    def dec(*a, **kw):
        if session.get("role") != "user":
            flash("Please log in as a user.", "error")
            return redirect(url_for("login"))
        return f(*a, **kw)
    return dec

# ── Model cache ───────────────────────────────────────────────────────────────
_model_cache = {}

def _load_model():
    if _model_cache: return _model_cache
    if FACE_RECOGNITION_AVAILABLE:
        pkl = os.path.join(MODEL_DIR, "face_model.pkl")
        if os.path.exists(pkl):
            with open(pkl,"rb") as f: data = pickle.load(f)
            _model_cache.update({"type":"face_recognition",
                                  "encodings":data["encodings"],"labels":data["labels"]})
    else:
        xml  = os.path.join(MODEL_DIR, "lbph_model.xml")
        lmap = os.path.join(MODEL_DIR, "label_map.pkl")
        if os.path.exists(xml) and os.path.exists(lmap):
            rec = cv2.face.LBPHFaceRecognizer_create(); rec.read(xml)
            with open(lmap,"rb") as f: label_map = pickle.load(f)
            _model_cache.update({"type":"lbph","recognizer":rec,"label_map":label_map})
    return _model_cache

def _get_user(user_id):
    conn = get_db()
    row  = conn.execute("SELECT * FROM users WHERE user_id=?",(user_id,)).fetchone()
    conn.close(); return row

def _mark_attendance(user_id, name, confidence):
    today    = date.today().isoformat()
    now_time = datetime.now().strftime("%H:%M:%S")
    conn = get_db()
    try:
        conn.execute("INSERT OR IGNORE INTO attendance(user_id,name,date,time,confidence)"
                     " VALUES(?,?,?,?,?)",(user_id,name,today,now_time,confidence))
        conn.commit()
        changed = conn.execute("SELECT changes() AS c").fetchone()["c"]
    except: changed = 0
    finally: conn.close()
    return changed > 0

# ─────────────────────────────────────────────────────────────────────────────
# PAGE ROUTES
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("landing.html")

@app.route("/login", methods=["GET","POST"])
def login():
    if request.method == "POST":
        role     = request.form.get("role","admin")
        username = request.form.get("username","").strip()
        password = request.form.get("password","").strip()

        if role == "admin":
            conn  = get_db()
            admin = conn.execute("SELECT * FROM admins WHERE username=? AND password=?",
                                 (username,password)).fetchone()
            conn.close()
            if admin:
                session.clear()
                session["role"]  = "admin"
                session["admin"] = username
                return redirect(url_for("admin_dashboard"))
            flash("Invalid admin credentials.","error")

        else:  # user login by email
            conn = get_db()
            user = conn.execute("SELECT * FROM users WHERE email=? AND password=?",
                                (username,password)).fetchone()
            conn.close()
            if user:
                session.clear()
                session["role"]    = "user"
                session["user_id"] = user["user_id"]
                session["name"]    = user["name"]
                return redirect(url_for("user_dashboard"))
            flash("Invalid email or password.","error")

    return render_template("login.html")


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


# ─────────────────────────────────────────────────────────────────────────────
# USER SELF-REGISTRATION (public)
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/user/register", methods=["GET"])
def user_register_page():
    return render_template("user_register.html")


@app.route("/api/user/register", methods=["POST"])
def api_user_register():
    data = request.get_json()
    name     = data.get("name","").strip()
    user_id  = data.get("user_id","").strip()
    email    = data.get("email","").strip()
    password = data.get("password","").strip()
    inst_type = data.get("institution_type","office").strip()
    inst_name = data.get("institution_name","").strip()
    dept      = data.get("department","").strip()
    images    = data.get("images",[])

    if not all([name, user_id, email, password, inst_type, inst_name, dept]):
        return jsonify({"success":False,"message":"All fields are required."}), 400
    if len(images) < 5:
        return jsonify({"success":False,"message":"Please capture at least 5 face images."}), 400

    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO users(user_id,name,email,password,institution_type,institution_name,department)"
            " VALUES(?,?,?,?,?,?,?)",
            (user_id,name,email,password,inst_type,inst_name,dept)
        )
        conn.commit()
    except sqlite3.IntegrityError as e:
        conn.close()
        msg = "Email already registered." if "email" in str(e) else "User ID already taken."
        return jsonify({"success":False,"message":msg}), 409
    except Exception as e:
        conn.close()
        return jsonify({"success":False,"message":str(e)}), 500
    finally:
        if conn: conn.close()

    # Save face images
    user_dir = os.path.join(DATASET_DIR, f"{user_id}_{name}")
    os.makedirs(user_dir, exist_ok=True)
    saved = 0
    for idx, img_b64 in enumerate(images):
        try:
            _, encoded = img_b64.split(",",1)
            frame = cv2.imdecode(np.frombuffer(base64.b64decode(encoded), np.uint8), cv2.IMREAD_COLOR)
            if frame is not None:
                cv2.imwrite(os.path.join(user_dir, f"{idx+1}.jpg"), frame)
                saved += 1
        except: continue

    return jsonify({"success":True,"message":f"Registered successfully with {saved} face images!"})


# ─────────────────────────────────────────────────────────────────────────────
# ADMIN ROUTES
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/admin/dashboard")
@admin_required
def admin_dashboard():
    return render_template("admin_dashboard.html")


@app.route("/admin/register")
@admin_required
def admin_register():
    return render_template("register.html")


@app.route("/api/register", methods=["POST"])
@admin_required
def api_register():
    data    = request.get_json()
    name      = data.get("name","").strip()
    user_id   = data.get("user_id","").strip()
    email     = data.get("email","admin_registered@system.local").strip()
    password  = data.get("password","changeme123").strip()
    inst_type = data.get("institution_type","office").strip()
    inst_name = data.get("institution_name","").strip()
    dept      = data.get("department","").strip()
    images    = data.get("images",[])

    if not name or not user_id:
        return jsonify({"success":False,"message":"Name and User ID are required."}), 400

    conn = get_db()
    try:
        conn.execute(
            "INSERT OR REPLACE INTO users(user_id,name,email,password,institution_type,institution_name,department)"
            " VALUES(?,?,?,?,?,?,?)",
            (user_id,name,email,password,inst_type,inst_name,dept)
        )
        conn.commit()
    except Exception as e:
        conn.close()
        return jsonify({"success":False,"message":str(e)}), 500
    finally:
        if conn: conn.close()

    user_dir = os.path.join(DATASET_DIR, f"{user_id}_{name}")
    os.makedirs(user_dir, exist_ok=True)
    saved = 0
    for idx, img_b64 in enumerate(images):
        try:
            _, encoded = img_b64.split(",",1)
            frame = cv2.imdecode(np.frombuffer(base64.b64decode(encoded), np.uint8), cv2.IMREAD_COLOR)
            if frame is not None:
                cv2.imwrite(os.path.join(user_dir, f"{idx+1}.jpg"), frame)
                saved += 1
        except: continue

    return jsonify({"success":True,"message":f"Registered {name} with {saved} images."})


@app.route("/train")
@admin_required
def train_page():
    return render_template("train.html")


@app.route("/api/train", methods=["POST"])
@admin_required
def api_train():
    _model_cache.clear()
    return _train_face_recognition() if FACE_RECOGNITION_AVAILABLE else _train_opencv_lbph()


def _train_face_recognition():
    known_encodings, known_labels, count = [], [], 0
    for person_folder in os.listdir(DATASET_DIR):
        fp = os.path.join(DATASET_DIR, person_folder)
        if not os.path.isdir(fp): continue
        uid = person_folder.split("_")[0]
        for img_file in os.listdir(fp):
            try:
                img  = face_recognition.load_image_file(os.path.join(fp,img_file))
                encs = face_recognition.face_encodings(img)
                if encs:
                    known_encodings.append(encs[0]); known_labels.append(uid); count += 1
            except: continue
    if not known_encodings:
        return jsonify({"success":False,"message":"No faces found in dataset."}), 400
    with open(os.path.join(MODEL_DIR,"face_model.pkl"),"wb") as f:
        pickle.dump({"encodings":known_encodings,"labels":known_labels},f)
    return jsonify({"success":True,"message":f"Training complete. {count} face(s) encoded.","count":count})


def _train_opencv_lbph():
    recognizer = cv2.face.LBPHFaceRecognizer_create()
    faces, labels, label_map, ctr = [], [], {}, 0
    for person_folder in os.listdir(DATASET_DIR):
        fp = os.path.join(DATASET_DIR, person_folder)
        if not os.path.isdir(fp): continue
        uid = person_folder.split("_")[0]
        if uid not in label_map: label_map[uid] = ctr; ctr += 1
        for img_file in os.listdir(fp):
            img = cv2.imread(os.path.join(fp,img_file), cv2.IMREAD_GRAYSCALE)
            if img is None: continue
            for (x,y,w,h) in face_cascade.detectMultiScale(img,1.3,5):
                faces.append(img[y:y+h,x:x+w]); labels.append(label_map[uid])
    if not faces:
        return jsonify({"success":False,"message":"No faces detected in dataset."}), 400
    recognizer.train(faces, np.array(labels))
    recognizer.save(os.path.join(MODEL_DIR,"lbph_model.xml"))
    with open(os.path.join(MODEL_DIR,"label_map.pkl"),"wb") as f:
        pickle.dump({v:k for k,v in label_map.items()},f)
    return jsonify({"success":True,"message":f"LBPH training complete. {len(faces)} sample(s).","count":len(faces)})


@app.route("/api/attendance")
@admin_required
def api_attendance():
    fd = request.args.get("date","")
    conn = get_db()
    rows = conn.execute(
        "SELECT * FROM attendance WHERE date=? ORDER BY date DESC,time DESC" if fd
        else "SELECT * FROM attendance ORDER BY date DESC,time DESC",
        (fd,) if fd else ()
    ).fetchall()
    conn.close()
    return jsonify([dict(r) for r in rows])


@app.route("/api/stats")
@admin_required
def api_stats():
    conn = get_db()
    users      = conn.execute("SELECT * FROM users").fetchall()
    total_days = conn.execute("SELECT COUNT(DISTINCT date) AS d FROM attendance").fetchone()["d"]
    stats = []
    for u in users:
        count = conn.execute("SELECT COUNT(*) AS c FROM attendance WHERE user_id=?",
                             (u["user_id"],)).fetchone()["c"]
        stats.append({"user_id":u["user_id"],"name":u["name"],
                      "institution_type":u["institution_type"],
                      "institution_name":u["institution_name"],
                      "department":u["department"],
                      "days_present":count,"total_days":total_days,
                      "percentage":round((count/total_days*100) if total_days else 0,1),
                      "registered_at":u["registered_at"]})
    conn.close()
    return jsonify(stats)


@app.route("/api/users")
@admin_required
def api_users():
    conn  = get_db()
    users = conn.execute("SELECT * FROM users ORDER BY registered_at DESC").fetchall()
    conn.close()
    return jsonify([dict(u) for u in users])


@app.route("/api/users/<user_id>", methods=["DELETE"])
@admin_required
def api_delete_user(user_id):
    conn = get_db()
    conn.execute("DELETE FROM users WHERE user_id=?",(user_id,))
    conn.execute("DELETE FROM attendance WHERE user_id=?",(user_id,))
    conn.commit(); conn.close()
    for folder in os.listdir(DATASET_DIR):
        if folder.startswith(user_id+"_"):
            shutil.rmtree(os.path.join(DATASET_DIR,folder), ignore_errors=True)
    _model_cache.clear()
    return jsonify({"success":True})


@app.route("/api/download_csv")
@admin_required
def download_csv():
    fd = request.args.get("date","")
    conn = get_db()
    rows = conn.execute(
        "SELECT user_id,name,date,time,confidence FROM attendance WHERE date=? ORDER BY date DESC,time DESC" if fd
        else "SELECT user_id,name,date,time,confidence FROM attendance ORDER BY date DESC,time DESC",
        (fd,) if fd else ()
    ).fetchall(); conn.close()
    out = io.StringIO()
    w   = csv.writer(out)
    w.writerow(["User ID","Name","Date","Time","Confidence (%)"])
    for r in rows: w.writerow([r["user_id"],r["name"],r["date"],r["time"],r["confidence"]])
    out.seek(0)
    return Response(out.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition":f"attachment;filename=attendance_{fd or 'all'}.csv"})


@app.route("/api/model_status")
def api_model_status():
    has_fr   = os.path.exists(os.path.join(MODEL_DIR,"face_model.pkl"))
    has_lbph = os.path.exists(os.path.join(MODEL_DIR,"lbph_model.xml"))
    return jsonify({"trained":has_fr or has_lbph,
                    "method":"face_recognition" if has_fr else ("lbph" if has_lbph else "none"),
                    "fr_available":FACE_RECOGNITION_AVAILABLE})


# ─────────────────────────────────────────────────────────────────────────────
# USER ROUTES (logged-in user)
# ─────────────────────────────────────────────────────────────────────────────
@app.route("/user/dashboard")
@user_required
def user_dashboard():
    user = _get_user(session["user_id"])
    return render_template("user_dashboard.html", user=user)


@app.route("/api/user/attendance")
@user_required
def api_user_attendance():
    uid  = session["user_id"]
    conn = get_db()
    
    # Get user records
    rows = conn.execute(
        "SELECT * FROM attendance WHERE user_id=? ORDER BY date DESC, time DESC LIMIT 60",
        (uid,)
    ).fetchall()
    
    # Get total unique days in system for % calculation
    total_days = conn.execute("SELECT COUNT(DISTINCT date) AS d FROM attendance").fetchone()["d"]
    
    conn.close()
    return jsonify({
        "records": [dict(r) for r in rows],
        "total_days": total_days
    })


@app.route("/api/recognize", methods=["POST"])
def api_recognize():
    """Works for both admin attendance page and user self-scan."""
    if session.get("role") not in ("admin","user"):
        return jsonify({"success":False,"message":"Not authenticated."}), 401

    data    = request.get_json()
    img_b64 = data.get("image","")
    # Optional: restrict to logged-in user_id when called from user dashboard
    restrict_uid = data.get("restrict_uid", None)

    try:
        _, encoded = img_b64.split(",",1)
        frame = cv2.imdecode(np.frombuffer(base64.b64decode(encoded), np.uint8), cv2.IMREAD_COLOR)
    except Exception as e:
        return jsonify({"success":False,"message":f"Bad image: {e}"}), 400

    model = _load_model()
    if not model:
        return jsonify({"success":False,"message":"Model not trained yet."}), 400

    results = []
    if model["type"] == "face_recognition":
        rgb  = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        locs = face_recognition.face_locations(rgb)
        encs = face_recognition.face_encodings(rgb, locs)
        for face_enc, (top,right,bottom,left) in zip(encs, locs):
            dists    = face_recognition.face_distance(model["encodings"], face_enc)
            if not len(dists): continue
            best_idx  = int(np.argmin(dists))
            best_dist = float(dists[best_idx])
            conf      = round((1-best_dist)*100, 1)
            if best_dist < 0.55:
                uid  = model["labels"][best_idx]
                if restrict_uid and uid != restrict_uid:
                    results.append({"user_id":None,"name":"Not You","confidence":conf,
                                    "box":[left,top,right,bottom],"marked":False})
                    continue
                row  = _get_user(uid)
                name = row["name"] if row else uid
                new  = _mark_attendance(uid, name, conf)
                results.append({"user_id":uid,"name":name,"confidence":conf,
                                 "box":[left,top,right,bottom],"marked":new})
            else:
                results.append({"user_id":None,"name":"Unknown","confidence":conf,
                                 "box":[left,top,right,bottom],"marked":False})
    else:
        gray     = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        detected = face_cascade.detectMultiScale(gray, 1.3, 5)
        for (x,y,w,h) in detected:
            roi = gray[y:y+h, x:x+w]
            label_int, dist = model["recognizer"].predict(roi)
            conf = round(max(0,(1-dist/100))*100, 1)
            if dist < 70:
                uid  = model["label_map"].get(label_int, str(label_int))
                if restrict_uid and uid != restrict_uid:
                    results.append({"user_id":None,"name":"Not You","confidence":conf,
                                    "box":[int(x),int(y),int(x+w),int(y+h)],"marked":False})
                    continue
                row  = _get_user(uid)
                name = row["name"] if row else uid
                new  = _mark_attendance(uid, name, conf)
                results.append({"user_id":uid,"name":name,"confidence":conf,
                                 "box":[int(x),int(y),int(x+w),int(y+h)],"marked":new})
            else:
                results.append({"user_id":None,"name":"Unknown","confidence":0.0,
                                 "box":[int(x),int(y),int(x+w),int(y+h)],"marked":False})

    return jsonify({"success":True,"faces":results})


# Keep old /attendance route for admin
@app.route("/attendance")
@admin_required
def attendance():
    return render_template("attendance.html")


# ─────────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    init_db()
    print("="*55)
    print("  Smart Attendance — Landing Page")
    print("  URL  : http://127.0.0.1:5000")
    print("  Admin: admin / admin123")
    print("  Users: self-register at /user/register")
    print("="*55)
    app.run(debug=True, host="0.0.0.0", port=5000)
