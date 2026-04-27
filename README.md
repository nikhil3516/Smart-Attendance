# Smart Attendance System ◈

An advanced, AI-powered Facial Recognition Attendance System designed for Schools, Colleges, and Offices. This platform eliminates proxy attendance (buddy punching) and provides real-time analytics for both administrators and users.

## ✨ Features

- **Advanced Face Recognition**: Uses neural embeddings to match faces with high accuracy in varied lighting.
- **Interactive Admin Dashboard**: Live statistics for total users, today's attendance, and average percentages.
- **User Self-Service**: Dedicated portal for users to register their faces and track their own attendance history.
- **Live Attendance Tracking**: Real-time camera feed with instant identity verification and logging.
- **Premium 3D Interface**: Industrial-grade UI using 3D visual elements for a modern, professional experience.
- **CSV Reporting**: Export attendance records with a single click for offline analysis.

## 🚀 Tech Stack

- **Backend**: Python / Flask
- **Frontend**: HTML5, Vanilla CSS, JavaScript
- **AI/ML**: OpenCV, Face Recognition, LBPH Algorithm
- **Database**: SQLite3

## 🛠️ Installation & Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/nikhil3516/Smart-Attendance.git
   cd Smart-Attendance
   ```

2. **Create a virtual environment**:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

4. **Initialize the database**:
   ```bash
   python init_db.py
   ```

5. **Run the application**:
   ```bash
   python app.py
   ```
   Access the portal at `http://127.0.0.1:5000`

## 🔑 Access Credentials

- **Admin Portal**: 
  - Username: `admin`
  - Password: `admin123`
- **User Portal**:
  - Register as a new user directly on the platform to access your dashboard.

## 🛡️ Security & Privacy

Data is stored locally in an encrypted-ready SQLite database. Facial datasets are managed securely within the project directory.

---
*Created as part of an Internship Project.*
