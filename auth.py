from flask import Blueprint, request, jsonify, session
import bcrypt
from models import db, Student, Admin

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/api/login', methods=['POST'])
def login():
    data = request.json
    user_type = data.get('user_type')
    email = data.get('email')
    password = data.get('password', '')  # Optional for students

    if user_type == 'student':
        # For students, check only by email (no password required)
        student = Student.query.filter_by(email=email).first()
        if student:
            session['user_id'] = student.id
            session['user_type'] = 'student'
            session['user_name'] = student.name
            session['student_id'] = student.id
            return jsonify({
                'message': 'Login successful',
                'user_type': 'student',
                'user_id': student.id,
                'user_name': student.name,
                'student_id': student.id
            })
        else:
            return jsonify({'error': 'Student not found. Please check your email.'}), 401
    
    elif user_type == 'admin':
        # For admin, check password
        admin = Admin.query.filter_by(username=email).first()
        if admin and bcrypt.checkpw(password.encode('utf-8'), admin.password_hash.encode('utf-8')):
            session['user_id'] = admin.id
            session['user_type'] = 'admin'
            session['user_name'] = admin.username
            return jsonify({
                'message': 'Login successful',
                'user_type': 'admin',
                'user_id': admin.id,
                'user_name': admin.username
            })
        else:
            return jsonify({'error': 'Invalid admin credentials'}), 401
    
    return jsonify({'error': 'Invalid user type'}), 401

@auth_bp.route('/api/logout')
def logout():
    session.clear()
    return jsonify({'message': 'Logout successful'})

@auth_bp.route('/api/check-auth')
def check_auth():
    if 'user_id' in session:
        response_data = {
            'authenticated': True,
            'user_type': session.get('user_type'),
            'user_name': session.get('user_name'),
            'user_id': session.get('user_id')
        }
        
        if session.get('user_type') == 'student':
            response_data['student_id'] = session.get('student_id')
        
        return jsonify(response_data)
    return jsonify({'authenticated': False})