from flask import Flask, request, jsonify, session, send_file
from flask_cors import CORS
from models import db, Student, Subject, Performance, StudyMaterial, Admin, RecentActivity
from auth import auth_bp
from ml_model import PerformancePredictor
import os
import bcrypt
from datetime import datetime, timedelta
from werkzeug.utils import secure_filename
import pandas as pd
import io

app = Flask(__name__)
app.config.from_object('config.Config')
CORS(app, supports_credentials=True)

db.init_app(app)

# Register blueprints
app.register_blueprint(auth_bp)

# Initialize ML model
ml_model = PerformancePredictor()

# File upload configuration
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size
ALLOWED_EXTENSIONS = {'pdf', 'doc', 'docx', 'txt', 'ppt', 'pptx', 'xls', 'xlsx'}

# Create upload folder
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

def allowed_file(filename):
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def calculate_grade(score):
    if score >= 90:
        return "EXCELLENT"
    elif score >= 80:
        return "VERY GOOD"
    elif score >= 70:
        return "GOOD"
    elif score >= 60:
        return "AVERAGE"
    else:
        return "NEEDS IMPROVEMENT"

# NEW: Helper function to log recent activities
def log_recent_activity(activity_type, description, activity_data=None, performed_by=None):
    """Log recent activity to database"""
    try:
        # Get performer from session if not provided
        if not performed_by and 'user_name' in session:
            performed_by = session.get('user_name')
        
        activity = RecentActivity(
            activity_type=activity_type,
            description=description,
            activity_data=activity_data or {},
            performed_by=performed_by or 'System'
        )
        db.session.add(activity)
        db.session.commit()
        return True
    except Exception as e:
        print(f"Error logging activity: {e}")
        return False

@app.route('/')
def home():
    return jsonify({"message": "Student Performance API"})

# Student routes - UPDATED
@app.route('/api/student/performance/<int:student_id>')
def get_student_performance(student_id):
    try:
        performances = Performance.query.filter_by(student_id=student_id).all()
        result = []
        total_score = 0
        total_max_score = 0
        
        for perf in performances:
            subject = Subject.query.get(perf.subject_id)
            if subject:  # Add this check
                percentage = round((perf.score / perf.max_score) * 100, 1) if perf.max_score else 0
                result.append({
                    'subject_name': subject.name,
                    'subject_id': subject.id,  # Add subject_id
                    'score': perf.score,
                    'max_score': perf.max_score,
                    'grade': perf.grade,
                    'percentage': percentage,
                    'date_recorded': perf.date_recorded.strftime('%Y-%m-%d') if perf.date_recorded else 'N/A'
                })
                total_score += perf.score
                total_max_score += perf.max_score
        
        overall_percentage = round((total_score / total_max_score) * 100, 1) if total_max_score > 0 else 0
        
        return jsonify({
            'student_id': student_id,
            'performances': result,
            'summary': {
                'total_subjects': len(result),
                'total_score': total_score,
                'total_max_score': total_max_score,
                'average_score': round(total_score / len(result), 1) if result else 0,
                'overall_percentage': overall_percentage,
                'overall_grade': calculate_grade(overall_percentage)
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/student/subject-performance/<int:student_id>/<int:subject_id>')
def get_subject_performance(student_id, subject_id):
    """Get detailed performance for a specific subject"""
    try:
        performance = Performance.query.filter_by(
            student_id=student_id, 
            subject_id=subject_id
        ).first()
        
        if not performance:
            return jsonify({'error': 'No performance data found for this subject'}), 404
        
        subject = Subject.query.get(subject_id)
        if not subject:
            return jsonify({'error': 'Subject not found'}), 404
        
        # Get student info
        student = Student.query.get(student_id)
        
        percentage = round((performance.score / performance.max_score) * 100, 1) if performance.max_score else 0
        
        # Get all performances for this subject across the class for comparison
        class_avg = db.session.query(
            db.func.avg(Performance.score).label('avg_score')
        ).join(Student).filter(
            Performance.subject_id == subject_id,
            Student.class_name == student.class_name
        ).scalar() or 0
        
        # Get rank in class for this subject
        all_scores = db.session.query(
            Performance.score,
            Student.name
        ).join(Student).filter(
            Performance.subject_id == subject_id,
            Student.class_name == student.class_name
        ).all()
        
        sorted_scores = sorted(all_scores, key=lambda x: x[0], reverse=True)
        rank = next((i+1 for i, (score, name) in enumerate(sorted_scores) 
                    if name == student.name), None)
        
        # Get improvement tips
        improvement_tips = get_improvement_tips(performance.grade, percentage)
        
        return jsonify({
            'subject_name': subject.name,
            'score': performance.score,
            'max_score': performance.max_score,
            'percentage': percentage,
            'grade': performance.grade,
            'date_recorded': performance.date_recorded.strftime('%Y-%m-%d') if performance.date_recorded else 'N/A',
            'student_name': student.name,
            'class_name': student.class_name,
            'comparison': {
                'class_average': round(class_avg, 1),
                'class_rank': rank,
                'total_students_in_class': len(sorted_scores)
            },
            'improvement_tips': improvement_tips
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

def get_improvement_tips(grade, percentage):
    """Generate improvement tips based on grade and percentage"""
    tips = []
    
    if grade == "NEEDS IMPROVEMENT":
        tips = [
            "Focus on fundamental concepts",
            "Attend extra help sessions",
            "Practice daily for at least 1 hour",
            "Review previous assignments and tests",
            "Seek help from teacher or tutor"
        ]
    elif grade == "AVERAGE":
        tips = [
            "Identify weak areas and focus on them",
            "Increase practice time to 1.5 hours daily",
            "Solve previous year question papers",
            "Form study groups with classmates",
            "Watch educational videos on difficult topics"
        ]
    elif grade == "GOOD":
        tips = [
            "Maintain consistent study schedule",
            "Challenge yourself with advanced problems",
            "Teach concepts to peers",
            "Participate in class discussions",
            "Set higher targets for next assessment"
        ]
    elif grade == "VERY GOOD":
        tips = [
            "Explore advanced topics beyond syllabus",
            "Help classmates who are struggling",
            "Participate in competitions",
            "Focus on application-based learning",
            "Mentor junior students"
        ]
    else:  # EXCELLENT
        tips = [
            "Maintain your excellent performance",
            "Take leadership in group studies",
            "Explore research opportunities",
            "Set examples for others",
            "Consider tutoring opportunities"
        ]
    
    return tips

@app.route('/api/student/study-materials')
def get_study_materials():
    try:
        materials = StudyMaterial.query.all()
        result = []
        for material in materials:
            subject = Subject.query.get(material.subject_id)
            result.append({
                'id': material.id,
                'subject_name': subject.name,
                'title': material.title,
                'description': material.description,
                'file_path': material.file_path,
                'upload_date': material.upload_date.strftime('%Y-%m-%d')
            })
        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Admin routes
@app.route('/api/admin/students', methods=['GET', 'POST'])
def manage_students():
    if request.method == 'POST':
        try:
            data = request.json
            student = Student(
                name=data['name'],
                email=data['email'],
                class_name=data['class_name']
            )
            db.session.add(student)
            db.session.flush()  # Get the student ID before commit
            
            # Log activity
            log_recent_activity(
                activity_type='student_registered',
                description=f'New student registered: {data["name"]}',
                activity_data={
                    'student_id': student.id,
                    'student_name': data['name'],
                    'email': data['email'],
                    'class_name': data['class_name']
                }
            )
            
            db.session.commit()
            return jsonify({'message': 'Student added successfully', 'student_id': student.id})
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    
    try:
        students = Student.query.all()
        result = []
        for student in students:
            result.append({
                'id': student.id,
                'name': student.name,
                'email': student.email,
                'class_name': student.class_name
            })
        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/students/<int:student_id>', methods=['PUT', 'DELETE'])
def manage_student(student_id):
    if request.method == 'PUT':
        try:
            data = request.json
            student = Student.query.get(student_id)
            if student:
                student.name = data.get('name', student.name)
                student.email = data.get('email', student.email)
                student.class_name = data.get('class_name', student.class_name)
                db.session.commit()
                return jsonify({'message': 'Student updated successfully'})
            return jsonify({'error': 'Student not found'}), 404
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    
    elif request.method == 'DELETE':
        try:
            student = Student.query.get(student_id)
            if student:
                # Log activity before deleting
                log_recent_activity(
                    activity_type='student_deleted',
                    description=f'Student deleted: {student.name}',
                    activity_data={
                        'student_id': student.id,
                        'student_name': student.name,
                        'email': student.email,
                        'class_name': student.class_name
                    }
                )
                
                db.session.delete(student)
                db.session.commit()
                return jsonify({'message': 'Student deleted successfully'})
            return jsonify({'error': 'Student not found'}), 404
        except Exception as e:
            return jsonify({'error': str(e)}), 500

@app.route('/api/admin/study-materials', methods=['GET', 'POST'])
def manage_study_materials():
    if request.method == 'POST':
        try:
            data = request.json
            material = StudyMaterial(
                subject_id=data['subject_id'],
                title=data['title'],
                description=data['description'],
                file_path=data.get('file_path', '')
            )
            db.session.add(material)
            db.session.flush()  # Get material ID
            
            # Log activity
            subject = Subject.query.get(data['subject_id'])
            log_recent_activity(
                activity_type='material_added',
                description=f'Study material added: {data["title"]}',
                activity_data={
                    'material_id': material.id,
                    'subject_name': subject.name if subject else 'Unknown',
                    'title': data['title'],
                    'description': data.get('description', '')
                }
            )
            
            db.session.commit()
            return jsonify({'message': 'Study material added successfully'})
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    
    try:
        materials = StudyMaterial.query.all()
        result = []
        for material in materials:
            subject = Subject.query.get(material.subject_id)
            result.append({
                'id': material.id,
                'subject_name': subject.name,
                'title': material.title,
                'description': material.description,
                'file_path': material.file_path
            })
        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/study-materials/<int:material_id>', methods=['DELETE'])
def delete_study_material(material_id):
    try:
        material = StudyMaterial.query.get(material_id)
        if material:
            # Log activity before deleting
            subject = Subject.query.get(material.subject_id)
            log_recent_activity(
                activity_type='material_deleted',
                description=f'Study material deleted: {material.title}',
                activity_data={
                    'material_id': material.id,
                    'subject_name': subject.name if subject else 'Unknown',
                    'title': material.title
                }
            )
            
            # Delete associated file if exists
            if material.file_path:
                file_path = os.path.join(app.config['UPLOAD_FOLDER'], material.file_path)
                if os.path.exists(file_path):
                    os.remove(file_path)
            
            db.session.delete(material)
            db.session.commit()
            return jsonify({'message': 'Study material deleted successfully'})
        return jsonify({'error': 'Study material not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/overall-performance')
def overall_performance():
    try:
        students = Student.query.all()
        result = []
        for student in students:
            performances = Performance.query.filter_by(student_id=student.id).all()
            student_data = {
                'student_id': student.id,
                'student_name': student.name,
                'class_name': student.class_name,
                'subject_count': len(performances)
            }
            total_score = 0
            total_max_score = 0
            
            for perf in performances:
                total_score += perf.score
                total_max_score += perf.max_score
            
            overall_percentage = round((total_score / total_max_score) * 100, 1) if total_max_score > 0 else 0
            student_data['overall_percentage'] = overall_percentage
            student_data['overall_grade'] = calculate_grade(overall_percentage)
            
            result.append(student_data)
        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# NEW: Recent Activities API
@app.route('/api/admin/recent-activities')
def get_recent_activities():
    """Get recent activities for admin dashboard"""
    try:
        # Get activities from last 30 days
        thirty_days_ago = datetime.utcnow() - timedelta(days=30)
        
        activities = RecentActivity.query.filter(
            RecentActivity.created_at >= thirty_days_ago
        ).order_by(RecentActivity.created_at.desc()).limit(50).all()
        
        activities_list = []
        for activity in activities:
            activity_dict = activity.to_dict()
            
            # Add icons and formatted text based on activity type
            if activity.activity_type == 'marks_uploaded':
                activity_dict['icon'] = '📊'
                if activity.activity_data:
                    subject_name = activity.activity_data.get('subject_name', 'Unknown Subject')
                    records = activity.activity_data.get('records_processed', 0)
                    activity_dict['formatted_text'] = f'{subject_name} Marks Uploaded'
                    activity_dict['details'] = f'{records} students updated'
                    activity_dict['color'] = '#667eea'
            elif activity.activity_type == 'material_added':
                activity_dict['icon'] = '📚'
                if activity.activity_data:
                    title = activity.activity_data.get('title', 'Unknown Material')
                    subject = activity.activity_data.get('subject_name', 'Unknown Subject')
                    activity_dict['formatted_text'] = f'{subject} Study Material Added'
                    activity_dict['details'] = title
                    activity_dict['color'] = '#28a745'
            elif activity.activity_type == 'material_deleted':
                activity_dict['icon'] = '🗑️'
                if activity.activity_data:
                    title = activity.activity_data.get('title', 'Unknown Material')
                    subject = activity.activity_data.get('subject_name', 'Unknown Subject')
                    activity_dict['formatted_text'] = f'{subject} Study Material Deleted'
                    activity_dict['details'] = title
                    activity_dict['color'] = '#dc3545'
            elif activity.activity_type == 'student_registered':
                activity_dict['icon'] = '👨‍🎓'
                if activity.activity_data:
                    student_name = activity.activity_data.get('student_name', 'New Student')
                    activity_dict['formatted_text'] = f'New Student Registered'
                    activity_dict['details'] = student_name
                    activity_dict['color'] = '#17a2b8'
            elif activity.activity_type == 'student_deleted':
                activity_dict['icon'] = '🗑️'
                if activity.activity_data:
                    student_name = activity.activity_data.get('student_name', 'Unknown Student')
                    activity_dict['formatted_text'] = f'Student Deleted'
                    activity_dict['details'] = student_name
                    activity_dict['color'] = '#dc3545'
            else:
                activity_dict['icon'] = '📝'
                activity_dict['formatted_text'] = activity.description
                activity_dict['details'] = ''
                activity_dict['color'] = '#6c757d'
            
            activities_list.append(activity_dict)
        
        return jsonify(activities_list)
        
    except Exception as e:
        print(f"Error getting recent activities: {e}")
        return jsonify({'error': str(e)}), 500

# File Upload Routes
@app.route('/api/admin/upload-material', methods=['POST'])
def upload_material_file():
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        subject_id = request.form.get('subject_id')
        title = request.form.get('title')
        description = request.form.get('description')
        
        if not subject_id or not title:
            return jsonify({'error': 'Subject ID and Title are required'}), 400
        
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        if file and allowed_file(file.filename):
            filename = secure_filename(file.filename)
            # Create unique filename to avoid conflicts
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            unique_filename = f"{timestamp}_{filename}"
            file_path = os.path.join(app.config['UPLOAD_FOLDER'], unique_filename)
            file.save(file_path)
            
            # Save to database
            material = StudyMaterial(
                subject_id=subject_id,
                title=title,
                description=description,
                file_path=unique_filename
            )
            db.session.add(material)
            db.session.flush()  # Get material ID
            
            # Log activity
            subject = Subject.query.get(subject_id)
            log_recent_activity(
                activity_type='material_added',
                description=f'Study material uploaded: {title}',
                activity_data={
                    'material_id': material.id,
                    'subject_name': subject.name if subject else 'Unknown',
                    'title': title,
                    'description': description,
                    'filename': filename
                }
            )
            
            db.session.commit()
            
            return jsonify({
                'message': 'Study material uploaded successfully',
                'file_path': unique_filename,
                'material_id': material.id,
                'title': title,
                'subject_id': subject_id
            })
        else:
            return jsonify({'error': 'File type not allowed. Supported types: PDF, DOC, DOCX, TXT, PPT, PPTX, XLS, XLSX'}), 400
            
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/download-material/<filename>')
def download_material(filename):
    try:
        # Security check - prevent directory traversal
        safe_filename = secure_filename(filename)
        file_path = os.path.join(app.config['UPLOAD_FOLDER'], safe_filename)
        
        if os.path.exists(file_path):
            return send_file(file_path, as_attachment=True)
        else:
            return jsonify({'error': 'File not found'}), 404
            
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/material-info/<int:material_id>')
def get_material_info(material_id):
    try:
        material = StudyMaterial.query.get(material_id)
        if material:
            subject = Subject.query.get(material.subject_id)
            return jsonify({
                'id': material.id,
                'subject_name': subject.name,
                'title': material.title,
                'description': material.description,
                'file_path': material.file_path,
                'upload_date': material.upload_date.strftime('%Y-%m-%d'),
                'has_file': bool(material.file_path and material.file_path.strip())
            })
        return jsonify({'error': 'Material not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/upload-marks', methods=['POST'])
def upload_marks():
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided'}), 400
        
        file = request.files['file']
        subject_id = request.form.get('subject_id')
        
        if not subject_id:
            return jsonify({'error': 'Please select a subject'}), 400
        
        if file.filename == '':
            return jsonify({'error': 'No file selected'}), 400
        
        if not file.filename.endswith(('.xlsx', '.xls', '.csv')):
            return jsonify({'error': 'Only Excel/CSV files are allowed'}), 400
        
        # Read Excel file
        if file.filename.endswith('.csv'):
            df = pd.read_csv(io.BytesIO(file.read()))
        else:
            df = pd.read_excel(io.BytesIO(file.read()))
        
        records_processed = 0
        errors = []
        new_students_created = 0
        
        # Process each row
        for index, row in df.iterrows():
            try:
                # Try to get email from various possible column names
                student_email = None
                for col_name in ['Email', 'email', 'EMAIL', 'Student Email', 'Student_Email', 'student_email']:
                    if col_name in df.columns:
                        student_email = str(row.get(col_name, '')).strip()
                        if student_email and student_email.lower() != 'nan':
                            break
                
                if not student_email or student_email.lower() == 'nan':
                    errors.append(f"Row {index + 2}: No valid email found in row")
                    continue
                
                # Try to get score from various possible column names
                score = None
                for col_name in ['Score', 'score', 'SCORE', 'Marks', 'marks', 'Mark', 'mark']:
                    if col_name in df.columns:
                        score_val = row.get(col_name)
                        if pd.notna(score_val):
                            try:
                                score = float(score_val)
                                break
                            except:
                                pass
                
                if score is None:
                    errors.append(f"Row {index + 2}: Missing or invalid score")
                    continue
                
                # Try to get student name
                student_name = None
                for col_name in ['Name', 'name', 'NAME', 'Student Name', 'Student_Name', 'student_name']:
                    if col_name in df.columns:
                        name_val = row.get(col_name)
                        if pd.notna(name_val):
                            student_name = str(name_val).strip()
                            break
                
                # Try to get class name
                class_name = None
                for col_name in ['Class', 'class', 'CLASS', 'Class Name', 'Class_Name', 'class_name']:
                    if col_name in df.columns:
                        class_val = row.get(col_name)
                        if pd.notna(class_val):
                            class_name = str(class_val).strip()
                            break
                
                # Find student by email (case-insensitive)
                student = Student.query.filter(
                    db.func.lower(Student.email) == db.func.lower(student_email)
                ).first()
                
                if not student:
                    # Create new student if not found
                    student_name = student_name or f"Student {student_email.split('@')[0]}"
                    class_name = class_name or "AIML"  # Default class
                    
                    student = Student(
                        name=student_name,
                        email=student_email.lower(),
                        class_name=class_name
                    )
                    db.session.add(student)
                    db.session.flush()  # Get the student ID
                    new_students_created += 1
                
                # Check if performance record already exists
                existing = Performance.query.filter_by(
                    student_id=student.id,
                    subject_id=subject_id
                ).first()
                
                if existing:
                    # Update existing record
                    existing.score = int(score)
                    existing.max_score = 100
                    existing.grade = calculate_grade(score)
                    existing.date_recorded = datetime.utcnow()
                else:
                    # Create new record
                    performance = Performance(
                        student_id=student.id,
                        subject_id=subject_id,
                        score=int(score),
                        max_score=100,
                        grade=calculate_grade(score),
                        date_recorded=datetime.utcnow()
                    )
                    db.session.add(performance)
                
                records_processed += 1
                
            except Exception as e:
                errors.append(f"Row {index + 2}: Error - {str(e)}")
        
        # Get subject name for logging
        subject = Subject.query.get(subject_id)
        subject_name = subject.name if subject else "Unknown Subject"
        
        # Log activity
        log_recent_activity(
            activity_type='marks_uploaded',
            description=f'{records_processed} marks uploaded for {subject_name}',
            activity_data={
                'subject_id': subject_id,
                'subject_name': subject_name,
                'records_processed': records_processed,
                'new_students_created': new_students_created,
                'filename': file.filename
            }
        )
        
        db.session.commit()
        
        response_data = {
            'message': f'Marks uploaded successfully for {subject_name}',
            'subject_name': subject_name,
            'filename': file.filename,
            'records_processed': records_processed,
            'new_students_created': new_students_created,
            'total_rows': len(df)
        }
        
        if errors:
            response_data['errors'] = errors[:20]
        
        return jsonify(response_data)
        
    except Exception as e:
        db.session.rollback()
        print(f"Upload error: {str(e)}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/download-marks-template')
def download_marks_template():
    """Download an Excel template for marks upload"""
    try:
        # Get actual students from database
        students = Student.query.all()
        
        # If no students in DB, use sample data
        if not students:
            data = {
                'Email': ['anu@example.com', 'archana@example.com', 'chandana@example.com', 
                         'divya@example.com', 'nanditha@example.com', 'poojitha@example.com',
                         'harshitha@example.com', 'rakshitha@example.com', 'sheetal@example.com'],
                'Name': ['Anu', 'Archana', 'Chandana', 'Divya', 'Nanditha', 'Poojitha', 
                        'Harshitha', 'Rakshitha', 'Sheetal'],
                'Class': ['AIML', 'AIML', 'AIML', 'AIML', 'AIML', 'AIML', 'AIML', 'AIML', 'AIML'],
                'Score': [85, 92, 78, 70, 75, 80, 68, 90, 95]
            }
        else:
            # Use actual students from database
            data = {
                'Email': [],
                'Name': [],
                'Class': [],
                'Score': []
            }
            for student in students:
                data['Email'].append(student.email)
                data['Name'].append(student.name)
                data['Class'].append(student.class_name)
                data['Score'].append('')  # Empty for user to fill
        
        df = pd.DataFrame(data)
        
        # Save to bytes
        output = io.BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='Marks', index=False)
            
            # Add instructions sheet
            instructions_df = pd.DataFrame({
                'Instruction': [
                    '1. Fill in the Score column for each student',
                    '2. Do not change the Email column values',
                    '3. Name and Class columns are optional',
                    '4. Save the file after filling',
                    '5. Select the subject from dropdown in admin panel',
                    '6. Upload the filled file'
                ]
            })
            instructions_df.to_excel(writer, sheet_name='Instructions', index=False)
        
        output.seek(0)
        
        return send_file(
            output,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name='marks_template.xlsx'
        )
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/predict-performance/<int:student_id>')
def predict_performance(student_id):
    try:
        performances = Performance.query.all()
        performance_data = []
        for perf in performances:
            performance_data.append({
                'student_id': perf.student_id,
                'subject_id': perf.subject_id,
                'score': perf.score
            })
        
        ml_model.train_model(performance_data)
        
        subjects = Subject.query.all()
        predictions = []
        
        for subject in subjects:
            prediction = ml_model.predict_performance(student_id, subject.id)
            predictions.append({
                'subject_id': subject.id,
                'subject_name': subject.name,
                'predicted_score': prediction['predicted_score'],
                'grade': prediction['grade'],
                'confidence': prediction.get('confidence', 'low'),
                'note': prediction.get('note', '')
            })
        
        return jsonify(predictions)
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/subjects')
def get_subjects():
    try:
        subjects = Subject.query.all()
        result = [{'id': subject.id, 'name': subject.name} for subject in subjects]
        return jsonify(result)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/update-performance', methods=['POST'])
def update_performance():
    """Direct API to update a student's performance for a subject"""
    try:
        data = request.json
        student_id = data.get('student_id')
        subject_id = data.get('subject_id')
        score = data.get('score')
        
        if not all([student_id, subject_id, score]):
            return jsonify({'error': 'Missing required fields'}), 400
        
        # Check if record exists
        existing = Performance.query.filter_by(
            student_id=student_id,
            subject_id=subject_id
        ).first()
        
        if existing:
            existing.score = score
            existing.grade = calculate_grade(score)
            existing.date_recorded = datetime.utcnow()
        else:
            performance = Performance(
                student_id=student_id,
                subject_id=subject_id,
                score=score,
                max_score=100,
                grade=calculate_grade(score),
                date_recorded=datetime.utcnow()
            )
            db.session.add(performance)
        
        db.session.commit()
        return jsonify({'message': 'Performance updated successfully'})
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

@app.route('/api/admin/check-database')
def check_database():
    """Debug endpoint to check database content"""
    try:
        students = Student.query.all()
        subjects = Subject.query.all()
        performances = Performance.query.all()
        activities = RecentActivity.query.all()
        
        result = {
            'students': [
                {
                    'id': s.id,
                    'name': s.name,
                    'email': s.email,
                    'class_name': s.class_name,
                    'created_at': s.created_at.strftime('%Y-%m-%d %H:%M:%S') if s.created_at else 'N/A'
                } for s in students
            ],
            'subjects': [
                {
                    'id': s.id,
                    'name': s.name
                } for s in subjects
            ],
            'performances': [
                {
                    'id': p.id,
                    'student_id': p.student_id,
                    'subject_id': p.subject_id,
                    'score': p.score,
                    'grade': p.grade,
                    'date_recorded': p.date_recorded.strftime('%Y-%m-%d %H:%M:%S') if p.date_recorded else 'N/A'
                } for p in performances
            ],
            'recent_activities': [
                {
                    'id': a.id,
                    'activity_type': a.activity_type,
                    'description': a.description,
                    'performed_by': a.performed_by,
                    'created_at': a.created_at.strftime('%Y-%m-%d %H:%M:%S') if a.created_at else 'N/A'
                } for a in activities
            ],
            'total_students': len(students),
            'total_subjects': len(subjects),
            'total_performances': len(performances),
            'total_activities': len(activities)
        }
        
        return jsonify(result)
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        
        # Add default subjects if not exists
        default_subjects = ['C Programming', 'Python', 'DBMS', 'Java', 'ADA']
        for subject_name in default_subjects:
            if not Subject.query.filter_by(name=subject_name).first():
                subject = Subject(name=subject_name)
                db.session.add(subject)
        
        # Add default admin if not exists
        if not Admin.query.filter_by(username='admin').first():
            password_hash = bcrypt.hashpw('admin123'.encode('utf-8'), bcrypt.gensalt())
            admin = Admin(username='admin', password_hash=password_hash.decode('utf-8'))
            db.session.add(admin)
        
        # Add sample students if none exist
        if not Student.query.first():
            students = [
                Student(name='Anu', email='anu@example.com', class_name='AIML'),
                Student(name='Archana', email='archana@example.com', class_name='AIML'),
                Student(name='Chandana', email='chandana@example.com', class_name='AIML'),
                Student(name='Divya', email='divya@example.com', class_name='AIML'),
                Student(name='Nanditha', email='nanditha@example.com', class_name='AIML'),
                Student(name='Poojitha', email='poojitha@example.com', class_name='AIML'),
                Student(name='Harshitha', email='harshitha@example.com', class_name='AIML'),
                Student(name='Rakshitha', email='rakshitha@example.com', class_name='AIML'),
                Student(name='Sheetal', email='sheetal@example.com', class_name='AIML'),
            ]
            
            for student in students:
                db.session.add(student)
            
            # Add sample performances
            subjects = Subject.query.all()
            sample_scores = [
                85, 90, 65, 72, 58, 92, 88, 92, 68, 75,
                78, 70, 85, 90, 75, 70, 95, 70, 65, 60,
                75, 68, 65, 80, 88, 80, 85, 75, 70, 90,
                68, 88, 70, 65, 75, 90, 85, 75, 65, 77,
                95, 78, 85, 93, 64
            ]
            
            score_index = 0
            for i, student in enumerate(students):
                for j, subject in enumerate(subjects):
                    if score_index < len(sample_scores):
                        score = sample_scores[score_index]
                        grade = calculate_grade(score)
                        
                        performance = Performance(
                            student_id=student.id,
                            subject_id=subject.id,
                            score=score,
                            max_score=100,
                            grade=grade,
                            date_recorded=datetime.utcnow()
                        )
                        db.session.add(performance)
                        score_index += 1
            
            # Add sample study materials
            for subject in subjects:
                material = StudyMaterial(
                    subject_id=subject.id,
                    title=f'{subject.name} Study Guide',
                    description=f'Complete study material for {subject.name}',
                    file_path='',
                    upload_date=datetime.utcnow()
                )
                db.session.add(material)
        
        db.session.commit()
        print("✅ Database initialized successfully!")
        print("📊 Default data added!")
        print("🔑 Admin credentials: username='admin', password='admin123'")
        print("🌐 Server running on: http://localhost:5000")
        print("📋 Recent Activities feature enabled!")
        
        # Print database status
        print("\n📋 Database Status:")
        print(f"Total Students: {Student.query.count()}")
        print(f"Total Subjects: {Subject.query.count()}")
        print(f"Total Performances: {Performance.query.count()}")
        print(f"Total Study Materials: {StudyMaterial.query.count()}")
        print(f"Total Recent Activities: {RecentActivity.query.count()}")
        
        # Print all student emails
        students = Student.query.all()
        print("\n👨‍🎓 Students in Database:")
        for student in students:
            print(f"  - {student.name} ({student.email}) - {student.class_name}")
        
        # Print sample Excel format
        print("\n📝 Excel Upload Format:")
        print("  Required Columns: Email, Score")
        print("  Optional Columns: Name, Class")
        print("  Example: Email: anu@example.com, Score: 85, Name: Anu, Class: AIML")
        
    app.run(debug=True, port=5000)