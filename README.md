# 🎯 Smart Attendance — Face Recognition Attendance System

A complete web-based attendance system using Flask, OpenCV, and optional `face_recognition` (dlib).

---

## 📁 Project Structure

```
face_attendance/
├── app.py                    ← Main Flask application
├── requirements.txt          ← Python dependencies
├── instance/
│   └── database.db           ← SQLite database (auto-created)
├── dataset/                  ← Captured face images per user
│   └── EMP001_Alice/
│       ├── 1.jpg
│       └── ...
├── model/                    ← Saved trained model
│   ├── face_model.pkl        ← face_recognition model
│   └── lbph_model.xml        ← OpenCV LBPH fallback model
├── templates/
│   ├── base.html
│   ├── login.html
│   ├── register.html
│   ├── train.html
│   ├── attendance.html
│   └── dashboard.html
└── static/
    ├── css/style.css
    └── js/
        ├── main.js
        ├── register.js
        ├── train.js
        ├── attendance.js
        └── dashboard.js
```

---

## ⚙️ Database Schema

```sql
CREATE TABLE admins (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT    UNIQUE NOT NULL,
    password TEXT    NOT NULL
);

CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE attendance (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    TEXT NOT NULL,
    name       TEXT NOT NULL,
    date       DATE NOT NULL,
    time       TIME NOT NULL,
    confidence REAL,
    UNIQUE(user_id, date)   -- prevents duplicate entries per day
);
```

---

## 🚀 Setup Instructions

### Step 1 — Install Python 3.9+

Make sure Python and pip are available:
```bash
python --version
```

### Step 2 — Create virtual environment (recommended)

```bash
python -m venv venv

# Activate on Windows
venv\Scripts\activate

# Activate on macOS/Linux
source venv/bin/activate
```

### Step 3 — Install dependencies

**Option A: Lightweight (OpenCV LBPH — no dlib needed)**
```bash
pip install flask opencv-python opencv-contrib-python numpy
```

**Option B: Full accuracy (face_recognition + dlib)**

On Ubuntu/Debian:
```bash
sudo apt-get install build-essential cmake libopenblas-dev liblapack-dev libx11-dev
pip install dlib face_recognition
pip install flask opencv-python opencv-contrib-python numpy
```

On macOS:
```bash
brew install cmake
pip install dlib face_recognition
pip install flask opencv-python opencv-contrib-python numpy
```

On Windows:
```bash
# Use pre-built dlib wheel from https://github.com/z-mahmud22/Dlib_Windows_Python3.x
pip install <dlib-whl-file>.whl
pip install face_recognition
pip install flask opencv-python opencv-contrib-python numpy
```

### Step 4 — Run the application

```bash
python app.py
```

Open your browser at: **http://127.0.0.1:5000**

Default credentials: `admin` / `admin123`

---

## 🖥️ Usage Flow

1. **Login** → `admin` / `admin123`
2. **Register** → Enter user name + ID → Start camera → Capture 20 face images → Register
3. **Train** → Click "Start Training" — builds the recognition model
4. **Attendance** → Click "Start" → System detects and marks attendance automatically
5. **Dashboard** → View records, filter by date, download CSV, view statistics

---

## 🔧 Configuration

Edit these variables at the top of `app.py` if needed:

| Variable | Default | Description |
|---|---|---|
| `SECRET_KEY` | env var or hardcoded | Flask session secret |
| `DATASET_DIR` | `./dataset` | Where face images are stored |
| `MODEL_DIR` | `./model` | Where trained model is saved |
| `DB_PATH` | `./instance/database.db` | SQLite database path |

Recognition thresholds (in `app.py`):
- `face_recognition`: distance < **0.55** (lower = stricter)
- LBPH: distance < **70** (lower = stricter)

---

## 🌐 Deployment

### Option 1: Render.com (free tier)

1. Push code to GitHub
2. New Web Service → connect repo
3. Build command: `pip install -r requirements.txt`
4. Start command: `gunicorn app:app`
5. Add env var: `SECRET_KEY=your-random-secret`

### Option 2: Railway.app

```bash
railway init
railway up
```

### Option 3: Docker

```dockerfile
FROM python:3.11-slim
RUN apt-get update && apt-get install -y libgl1 libglib2.0-0
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
RUN python -c "from app import init_db; init_db()"
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "app:app"]
```

```bash
docker build -t smartattendance .
docker run -p 5000:5000 smartattendance
```

### Option 4: VPS (Ubuntu)

```bash
pip install gunicorn
gunicorn -w 2 -b 0.0.0.0:5000 app:app

# With nginx as reverse proxy (recommended)
sudo apt install nginx
# Configure /etc/nginx/sites-available/faceattend
```

> ⚠️ **Note**: For webcam access in production, HTTPS is required by most browsers. Use a TLS certificate (Let's Encrypt / Cloudflare).

---

## 🛡️ Security Notes

- Change the admin password in the database after first login
- Use a strong `SECRET_KEY` in production
- Consider adding CSRF protection (`flask-wtf`) for production deployments
- Store passwords hashed (`werkzeug.security.generate_password_hash`) in production

---

## 🤔 Troubleshooting

| Issue | Fix |
|---|---|
| `ModuleNotFoundError: cv2.face` | Install `opencv-contrib-python` (not just `opencv-python`) |
| Camera not starting | Allow camera permission in browser; use HTTPS in production |
| "Model not trained" error | Go to Train page and click Start Training first |
| Low recognition accuracy | Register more images (20–30), ensure good lighting |
| `dlib` install fails | Use Option A (LBPH) or install pre-built wheel |

---

## 📜 License

MIT License — free for personal and commercial use.
