// admin.js - COMPLETE UPDATED CODE WITH REAL RECENT ACTIVITIES
const API_BASE = 'http://localhost:5000/api';
let overallChart = null;
let dashboardChart = null;

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', function() {
    checkAdminAuth();
    loadStudents();
    loadStudyMaterials();
    loadOverallPerformance();
    loadSubjects();
    
    // Load dashboard performance data
    loadDashboardPerformance();
    
    // Load recent activities
    loadRecentActivities();
    
    // Add event listeners
    document.getElementById('uploadMarksForm')?.addEventListener('submit', uploadMarks);
    document.getElementById('materialUploadForm')?.addEventListener('submit', uploadMaterial);
    
    // Show file names when selected
    document.getElementById('excelFile')?.addEventListener('change', function() {
        showFileName('excelFile', 'uploadPreview');
    });
    
    document.getElementById('materialFile')?.addEventListener('change', function() {
        showFileName('materialFile', 'fileName');
    });
});

// ==================== AUTHENTICATION ====================
async function checkAdminAuth() {
    const userType = localStorage.getItem('user_type');
    const userName = localStorage.getItem('user_name');
    
    if (userType === 'admin' && userName) {
        document.getElementById('adminName').textContent = userName;
        updateStats();
    } else {
        try {
            const response = await fetch(`${API_BASE}/check-auth`);
            const data = await response.json();
            
            if (data.authenticated && data.user_type === 'admin') {
                document.getElementById('adminName').textContent = data.user_name;
                updateStats();
            } else {
                window.location.href = 'index.html';
            }
        } catch (error) {
            console.error('Admin auth check failed:', error);
            window.location.href = 'index.html';
        }
    }
}

async function updateStats() {
    try {
        const [studentsRes, materialsRes, performanceRes] = await Promise.all([
            fetch(`${API_BASE}/admin/students`),
            fetch(`${API_BASE}/admin/study-materials`),
            fetch(`${API_BASE}/admin/overall-performance`)
        ]);

        const students = await studentsRes.json();
        const materials = await materialsRes.json();
        const performanceData = await performanceRes.json();

        document.getElementById('totalStudents').textContent = students.length;
        document.getElementById('totalMaterials').textContent = materials.length;
        
        // Calculate average performance
        if (performanceData.length > 0) {
            const totalPercentage = performanceData.reduce((sum, student) => {
                return sum + (student.overall_percentage || 0);
            }, 0);
            
            const avgPerformance = Math.round(totalPercentage / performanceData.length);
            document.getElementById('avgPerformance').textContent = avgPerformance + '%';
        }
        
    } catch (error) {
        console.error('Error updating stats:', error);
    }
}

// ==================== RECENT ACTIVITIES ====================
async function loadRecentActivities() {
    try {
        const response = await fetch(`${API_BASE}/admin/recent-activities`);
        const activities = await response.json();
        
        const recentActivityDiv = document.getElementById('recentActivity');
        if (!recentActivityDiv) return;
        
        if (!activities || activities.length === 0) {
            recentActivityDiv.innerHTML = `
                <div style="text-align: center; padding: 20px; color: #666;">
                    <div style="font-size: 2em; margin-bottom: 10px;">📝</div>
                    <h3>No Recent Activities</h3>
                    <p>Activities will appear here when you perform actions.</p>
                    <p><small>Upload marks, add students, or add study materials to see activities.</small></p>
                </div>
            `;
            return;
        }
        
        let activitiesHtml = '';
        activities.forEach(activity => {
            const timeAgo = activity.time_ago || 'Recently';
            const formattedTime = formatTime(activity.created_at) || timeAgo;
            
            // Determine border color based on activity type
            let borderColor = '#667eea'; // default
            if (activity.color) {
                borderColor = activity.color;
            } else if (activity.activity_type === 'marks_uploaded') {
                borderColor = '#667eea';
            } else if (activity.activity_type === 'material_added') {
                borderColor = '#28a745';
            } else if (activity.activity_type === 'student_registered') {
                borderColor = '#17a2b8';
            } else if (activity.activity_type.includes('deleted')) {
                borderColor = '#dc3545';
            }
            
            activitiesHtml += `
                <div class="recent-activity-item" style="border-left-color: ${borderColor};">
                    <div style="flex: 1;">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 5px;">
                            <span style="font-size: 1.2em;">${activity.icon || '📝'}</span>
                            <div class="activity-type">${activity.formatted_text || activity.description}</div>
                        </div>
                        ${activity.details ? `<div class="activity-details">${activity.details}</div>` : ''}
                        <div class="activity-meta">
                            <small>By: ${activity.performed_by || 'Admin'} • ${timeAgo}</small>
                        </div>
                    </div>
                    <span class="activity-time">${formattedTime}</span>
                </div>
            `;
        });
        
        recentActivityDiv.innerHTML = activitiesHtml;
        
    } catch (error) {
        console.error('Failed to load recent activities:', error);
        const recentActivityDiv = document.getElementById('recentActivity');
        if (recentActivityDiv) {
            recentActivityDiv.innerHTML = `
                <div style="text-align: center; padding: 20px; color: #dc3545;">
                    <div style="font-size: 2em; margin-bottom: 10px;">⚠️</div>
                    <h3>Error Loading Activities</h3>
                    <p>${error.message}</p>
                </div>
            `;
        }
    }
}

function formatTime(timestamp) {
    if (!timestamp) return '';
    
    try {
        const date = new Date(timestamp);
        const now = new Date();
        const diffMs = now - date;
        const diffHours = diffMs / (1000 * 60 * 60);
        
        if (diffHours < 24) {
            // Show time if today
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } else if (diffHours < 48) {
            return 'Yesterday';
        } else {
            // Show date if older
            return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
        }
    } catch (e) {
        return '';
    }
}

// ==================== DASHBOARD PERFORMANCE ====================
async function loadDashboardPerformance() {
    try {
        const response = await fetch(`${API_BASE}/admin/overall-performance`);
        const performanceData = await response.json();
        
        if (performanceData && performanceData.length > 0) {
            updateDashboardStats(performanceData);
            createDashboardChart(performanceData);
            updateTopPerformers(performanceData);
            updatePerformanceSummary(performanceData);
        } else {
            showNoDataMessage();
        }
    } catch (error) {
        console.error('Failed to load dashboard performance:', error);
        showNoDataMessage();
    }
}

function updateDashboardStats(performanceData) {
    if (performanceData.length > 0) {
        // Calculate average performance
        const totalPercentage = performanceData.reduce((sum, student) => {
            return sum + (student.overall_percentage || 0);
        }, 0);
        
        const avgPerformance = Math.round(totalPercentage / performanceData.length);
        const avgPerformanceElement = document.getElementById('avgPerformance');
        if (avgPerformanceElement) {
            avgPerformanceElement.textContent = avgPerformance + '%';
        }
        
        // Update total students
        const totalStudentsElement = document.getElementById('totalStudents');
        if (totalStudentsElement) {
            totalStudentsElement.textContent = performanceData.length;
        }
    }
}

function createDashboardChart(performanceData) {
    const ctx = document.getElementById('dashboardPerformanceChart')?.getContext('2d');
    
    if (!ctx) return;
    
    if (dashboardChart) {
        dashboardChart.destroy();
    }
    
    // Sort students by performance for better visualization
    const sortedData = [...performanceData].sort((a, b) => 
        (b.overall_percentage || 0) - (a.overall_percentage || 0)
    ).slice(0, 10); // Show top 10 students
    
    const studentNames = sortedData.map(student => 
        student.student_name.length > 15 
            ? student.student_name.substring(0, 12) + '...' 
            : student.student_name
    );
    const percentages = sortedData.map(student => student.overall_percentage || 0);
    
    // Create gradient for chart
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(102, 126, 234, 0.8)');
    gradient.addColorStop(1, 'rgba(118, 75, 162, 0.8)');
    
    dashboardChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: studentNames,
            datasets: [{
                label: 'Performance (%)',
                data: percentages,
                backgroundColor: gradient,
                borderColor: 'rgba(102, 126, 234, 1)',
                borderWidth: 2,
                borderRadius: 6,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    padding: 10,
                    callbacks: {
                        label: function(context) {
                            const student = sortedData[context.dataIndex];
                            return [
                                `Student: ${student.student_name}`,
                                `Class: ${student.class_name}`,
                                `Performance: ${student.overall_percentage}%`,
                                `Grade: ${student.overall_grade}`,
                                `Subjects: ${student.subject_count}`
                            ];
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    grid: { color: 'rgba(0, 0, 0, 0.1)' },
                    ticks: {
                        callback: function(value) {
                            return value + '%';
                        }
                    },
                    title: {
                        display: true,
                        text: 'Performance Percentage'
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: {
                        maxRotation: 45,
                        minRotation: 45
                    }
                }
            }
        }
    });
}

function updateTopPerformers(performanceData) {
    const topPerformersDiv = document.getElementById('topPerformers');
    if (!topPerformersDiv) return;
    
    const topPerformers = [...performanceData]
        .sort((a, b) => (b.overall_percentage || 0) - (a.overall_percentage || 0))
        .slice(0, 5); // Top 5 performers
    
    topPerformersDiv.innerHTML = '';
    
    if (topPerformers.length === 0) {
        topPerformersDiv.innerHTML = `
            <div style="text-align: center; padding: 20px; color: #666;">
                No performance data available
            </div>
        `;
        return;
    }
    
    const colors = ['#FFD700', '#C0C0C0', '#CD7F32', '#667eea', '#764ba2'];
    
    topPerformers.forEach((student, index) => {
        const rankIcon = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '🏅';
        
        const card = document.createElement('div');
        card.className = 'top-performer-card';
        card.style.cursor = 'pointer';
        card.onclick = () => showStudentDetails(student.student_id);
        
        card.innerHTML = `
            <div class="rank">${rankIcon}</div>
            <div class="percentage">${student.overall_percentage || 0}%</div>
            <div class="name">${student.student_name}</div>
            <div class="class">${student.class_name}</div>
            <div class="grade ${getBadgeClass(student.overall_grade || 'N/A')}" 
                  style="margin-top: 10px; padding: 4px 12px; border-radius: 15px; display: inline-block; font-size: 0.8em;">
                ${student.overall_grade || 'N/A'}
            </div>
        `;
        
        topPerformersDiv.appendChild(card);
    });
}

function updatePerformanceSummary(performanceData) {
    const tbody = document.getElementById('performanceSummary');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (performanceData.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px; color: #666;">
                    No performance data available
                </td>
            </tr>
        `;
        return;
    }
    
    // Sort by performance (highest first)
    const sortedData = [...performanceData].sort((a, b) => 
        (b.overall_percentage || 0) - (a.overall_percentage || 0)
    );
    
    sortedData.forEach((student, index) => {
        const row = document.createElement('tr');
        row.style.cursor = 'pointer';
        row.onclick = () => showStudentDetails(student.student_id);
        row.style.transition = 'background-color 0.2s';
        row.onmouseover = () => row.style.backgroundColor = 'rgba(102, 126, 234, 0.05)';
        row.onmouseout = () => row.style.backgroundColor = '';
        
        // Determine status based on performance
        let status = '';
        let statusColor = '';
        const percentage = student.overall_percentage || 0;
        
        if (percentage >= 90) {
            status = 'Excellent';
            statusColor = '#28a745';
        } else if (percentage >= 80) {
            status = 'Very Good';
            statusColor = '#17a2b8';
        } else if (percentage >= 70) {
            status = 'Good';
            statusColor = '#ffc107';
        } else if (percentage >= 60) {
            status = 'Average';
            statusColor = '#fd7e14';
        } else {
            status = 'Needs Help';
            statusColor = '#dc3545';
        }
        
        row.innerHTML = `
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef; text-align: center; font-weight: bold;">
                ${index + 1}
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef;">
                <strong>${student.student_name}</strong>
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef;">
                ${student.class_name}
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef; text-align: center;">
                <span style="font-weight: bold; color: #667eea; font-size: 1.1em;">
                    ${student.overall_percentage || 0}%
                </span>
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef;">
                <span class="performance-badge ${getBadgeClass(student.overall_grade || 'N/A')}">
                    ${student.overall_grade || 'N/A'}
                </span>
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef; text-align: center;">
                ${student.subject_count || 0}
            </td>
            <td style="padding: 12px; border-bottom: 1px solid #e9ecef;">
                <span style="color: ${statusColor}; font-weight: bold;">
                    ${status}
                </span>
            </td>
        `;
        
        tbody.appendChild(row);
    });
}

function showNoDataMessage() {
    const summaryDiv = document.getElementById('performanceSummary');
    const topPerformersDiv = document.getElementById('topPerformers');
    
    if (summaryDiv) {
        summaryDiv.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px; color: #666;">
                    <div style="font-size: 3em; margin-bottom: 10px;">📊</div>
                    <h3>No Performance Data Available</h3>
                    <p>Upload marks using Excel to see student performance.</p>
                    <button onclick="showSection('upload')" style="margin-top: 20px; padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 5px; cursor: pointer;">
                        📤 Upload Marks Now
                    </button>
                </td>
            </tr>
        `;
    }
    
    if (topPerformersDiv) {
        topPerformersDiv.innerHTML = `
            <div style="text-align: center; padding: 20px; color: #666;">
                <div style="font-size: 3em; margin-bottom: 10px;">🏆</div>
                <h3>No Performance Data</h3>
                <p>Upload marks to see top performers</p>
            </div>
        `;
    }
}

// ==================== STUDENT MANAGEMENT ====================
async function loadStudents() {
    try {
        const response = await fetch(`${API_BASE}/admin/students`);
        const students = await response.json();
        
        const tbody = document.querySelector('#studentsTable tbody');
        tbody.innerHTML = '';
        
        if (students.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; padding: 40px; color: #666;">
                        <div style="font-size: 3em; margin-bottom: 10px;">👨‍🎓</div>
                        <h3>No Students Found</h3>
                        <p>Add students using the "Add New Student" button above.</p>
                        <p><small>Students can also be created automatically during Excel upload.</small></p>
                    </td>
                </tr>
            `;
            return;
        }
        
        students.forEach((student, index) => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${index + 1}</td>
                <td>${student.name}</td>
                <td>${student.email}</td>
                <td>${student.class_name}</td>
                <td>
                    <button class="btn-edit" onclick="editStudent(${student.id}, '${student.name}', '${student.email}', '${student.class_name}')">✏️ Edit</button>
                    <button class="btn-danger" onclick="deleteStudent(${student.id})">🗑️ Delete</button>
                </td>
            `;
            tbody.appendChild(row);
        });
    } catch (error) {
        console.error('Failed to load students:', error);
        showMessage('Error loading students: ' + error.message, 'error');
    }
}

async function addStudent(event) {
    event.preventDefault();
    
    const studentData = {
        name: document.getElementById('studentName').value,
        email: document.getElementById('studentEmail').value,
        class_name: document.getElementById('studentClass').value
    };
    
    try {
        const response = await fetch(`${API_BASE}/admin/students`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(studentData)
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('✅ Student added successfully!', 'success');
            hideAddStudentForm();
            refreshAllData();
        } else {
            showMessage('❌ Error: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('❌ Failed to add student: ' + error.message, 'error');
    }
}

// ==================== STUDY MATERIALS ====================
async function loadStudyMaterials() {
    try {
        const response = await fetch(`${API_BASE}/admin/study-materials`);
        const materials = await response.json();
        
        const materialsGrid = document.getElementById('materialsGrid');
        materialsGrid.innerHTML = '';
        
        if (materials.length === 0) {
            materialsGrid.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #666; grid-column: 1 / -1;">
                    <div style="font-size: 3em; margin-bottom: 10px;">📚</div>
                    <h3>No Study Materials Available</h3>
                    <p>Add study materials using the "Add New Material" button above.</p>
                </div>
            `;
            return;
        }
        
        materials.forEach(material => {
            const card = document.createElement('div');
            card.className = 'material-card';
            
            let fileSection = '';
            if (material.file_path && material.file_path !== '') {
                fileSection = `
                    <div class="material-actions">
                        <a href="${API_BASE}/download-material/${material.file_path}" 
                           class="btn-download" download>📥 Download</a>
                        <button class="btn-danger" onclick="deleteStudyMaterial(${material.id})">🗑️ Delete</button>
                    </div>
                `;
            } else {
                fileSection = `
                    <div class="material-actions">
                        <button class="btn-danger" onclick="deleteStudyMaterial(${material.id})">🗑️ Delete</button>
                    </div>
                `;
            }
            
            card.innerHTML = `
                <div class="subject">${material.subject_name}</div>
                <h3>${material.title}</h3>
                <p>${material.description}</p>
                <div class="material-meta">
                    <small>File: ${material.file_path || 'No file attached'}</small>
                </div>
                ${fileSection}
            `;
            
            materialsGrid.appendChild(card);
        });
    } catch (error) {
        console.error('Failed to load study materials:', error);
        showMessage('Error loading study materials: ' + error.message, 'error');
    }
}

async function loadSubjects() {
    try {
        const response = await fetch(`${API_BASE}/subjects`);
        const subjects = await response.json();
        
        // Populate subject dropdowns
        const subjectSelect = document.getElementById('subjectSelect');
        const materialSubject = document.getElementById('materialSubject');
        
        subjectSelect.innerHTML = '<option value="">Select Subject</option>';
        materialSubject.innerHTML = '<option value="">Select Subject</option>';
        
        subjects.forEach(subject => {
            const option1 = document.createElement('option');
            option1.value = subject.id;
            option1.textContent = subject.name;
            if (subjectSelect) subjectSelect.appendChild(option1);
            
            const option2 = document.createElement('option');
            option2.value = subject.id;
            option2.textContent = subject.name;
            if (materialSubject) materialSubject.appendChild(option2);
        });
    } catch (error) {
        console.error('Failed to load subjects:', error);
    }
}

// ==================== UPLOAD MARKS ====================
async function uploadMarks(event) {
    event.preventDefault();
    
    const form = document.getElementById('uploadMarksForm');
    const formData = new FormData(form);
    
    const subjectSelect = document.getElementById('subjectSelect');
    const selectedSubject = subjectSelect.options[subjectSelect.selectedIndex];
    
    if (!selectedSubject.value) {
        showMessage('❌ Please select a subject before uploading', 'error');
        return;
    }
    
    try {
        showMessage('⏳ Uploading marks... This may take a moment.', 'info');
        
        const response = await fetch(`${API_BASE}/admin/upload-marks`, {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (response.ok) {
            let successMessage = `✅ Marks uploaded successfully!`;
            if (data.records_processed > 0) {
                successMessage += ` ${data.records_processed} records processed.`;
            }
            if (data.new_students_created > 0) {
                successMessage += ` ${data.new_students_created} new students created.`;
            }
            
            showMessage(successMessage, 'success');
            
            // Preview the uploaded data
            const previewDiv = document.getElementById('uploadPreview');
            let errorsHtml = '';
            
            if (data.errors && data.errors.length > 0) {
                errorsHtml = `
                    <div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin-top: 15px; border: 1px solid #ffc107;">
                        <h4 style="color: #856404; margin-bottom: 10px;">⚠️ Upload Issues:</h4>
                        <ul style="font-size: 0.85em; margin: 0; padding-left: 20px; max-height: 200px; overflow-y: auto;">
                            ${data.errors.slice(0, 10).map(error => `<li style="margin-bottom: 5px;">${error}</li>`).join('')}
                        </ul>
                        ${data.errors.length > 10 ? `<p style="margin-top: 10px; color: #666; font-size: 0.9em;">... and ${data.errors.length - 10} more issues</p>` : ''}
                    </div>
                `;
            }
            
            let summaryHtml = '';
            if (data.records_processed > 0) {
                summaryHtml = `
                    <div style="background: #d4edda; padding: 20px; border-radius: 10px; color: #155724; margin-bottom: 20px;">
                        <div style="display: flex; align-items: center; margin-bottom: 15px;">
                            <span style="font-size: 24px; margin-right: 10px;">✅</span>
                            <h3 style="margin: 0;">Excel Data Uploaded Successfully!</h3>
                        </div>
                        
                        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin: 15px 0;">
                            <div style="background: rgba(255, 255, 255, 0.5); padding: 15px; border-radius: 8px; text-align: center;">
                                <div style="font-size: 1.5em; font-weight: bold;">${data.subject_name}</div>
                                <div style="font-size: 0.9em;">Subject</div>
                            </div>
                            <div style="background: rgba(255, 255, 255, 0.5); padding: 15px; border-radius: 8px; text-align: center;">
                                <div style="font-size: 1.5em; font-weight: bold;">${data.records_processed}</div>
                                <div style="font-size: 0.9em;">Records Processed</div>
                            </div>
                        </div>
                        
                        <p><strong>File:</strong> ${data.filename}</p>
                        <p><strong>Total Rows:</strong> ${data.total_rows}</p>
                        ${data.new_students_created > 0 ? `<p><strong>New Students Created:</strong> ${data.new_students_created}</p>` : ''}
                        
                        <div style="margin-top: 20px; padding: 15px; background: #c3e6cb; border-radius: 8px;">
                            <h4 style="margin-bottom: 10px;">🎯 What happens next?</h4>
                            <ul style="margin: 10px 0; padding-left: 20px;">
                                <li>Data is now stored in the database</li>
                                <li>Students can view their updated marks immediately</li>
                                <li>Performance charts and predictions are updated</li>
                                <li>Overall statistics are recalculated</li>
                                <li>Activity is logged in Recent Activities</li>
                            </ul>
                            <p style="margin-top: 10px;"><strong>Note to students:</strong> They should refresh their dashboard to see the updated marks.</p>
                        </div>
                    </div>
                `;
            } else {
                summaryHtml = `
                    <div style="background: #f8d7da; padding: 20px; border-radius: 10px; color: #721c24;">
                        <div style="display: flex; align-items: center; margin-bottom: 15px;">
                            <span style="font-size: 24px; margin-right: 10px;">❌</span>
                            <h3 style="margin: 0;">Upload Failed</h3>
                        </div>
                        <p>No records were processed. Please check your Excel file format.</p>
                        <div style="margin-top: 15px; padding: 15px; background: #f5c6cb; border-radius: 8px;">
                            <h4 style="margin-bottom: 10px;">📝 Required Excel Format:</h4>
                            <ul style="margin: 10px 0; padding-left: 20px;">
                                <li><strong>Email</strong> (required) - Student's email address</li>
                                <li><strong>Score</strong> (required) - Marks scored (0-100)</li>
                                <li><strong>Name</strong> (optional) - Student's name</li>
                                <li><strong>Class</strong> (optional) - Student's class</li>
                            </ul>
                            <p><strong>Note:</strong> The system will match students by email address.</p>
                        </div>
                    </div>
                `;
            }
            
            if (previewDiv) {
                previewDiv.innerHTML = summaryHtml + errorsHtml;
            }
            
            form.reset();
            refreshAllData();
            
        } else {
            showMessage('❌ Error: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('❌ Upload failed: ' + error.message, 'error');
    }
}

async function uploadMaterial(event) {
    event.preventDefault();
    
    const form = document.getElementById('materialUploadForm');
    const formData = new FormData(form);
    
    // Validate required fields
    const title = document.getElementById('materialTitle').value;
    const subjectId = document.getElementById('materialSubject').value;
    const file = document.getElementById('materialFile').files[0];
    
    if (!title || !subjectId || !file) {
        showMessage('❌ Please fill all required fields and select a file', 'error');
        return;
    }
    
    try {
        showMessage('⏳ Uploading study material...', 'info');
        
        const response = await fetch(`${API_BASE}/admin/upload-material`, {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage('✅ Study material uploaded successfully!', 'success');
            hideAddMaterialForm();
            refreshAllData();
        } else {
            showMessage('❌ Error: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('❌ Upload failed: ' + error.message, 'error');
    }
}

function showFileName(inputId, displayId) {
    const input = document.getElementById(inputId);
    const display = document.getElementById(displayId);
    
    if (input && input.files.length > 0) {
        const fileName = input.files[0].name;
        const fileSize = (input.files[0].size / 1024 / 1024).toFixed(2); // MB
        
        if (displayId === 'uploadPreview') {
            if (display) {
                display.innerHTML = `
                    <div style="background: #e7f3ff; padding: 10px; border-radius: 5px; margin-top: 10px;">
                        <strong>Selected file:</strong> ${fileName} (${fileSize} MB)
                    </div>
                `;
            }
        } else {
            if (display) {
                display.textContent = `Selected: ${fileName} (${fileSize} MB)`;
            }
        }
    }
}

async function downloadTemplate() {
    try {
        showMessage('⏳ Downloading template...', 'info');
        
        const response = await fetch(`${API_BASE}/admin/download-marks-template`);
        
        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'marks_template.xlsx';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            
            showMessage('📋 Template downloaded successfully!', 'success');
            
            // Show instructions
            const previewDiv = document.getElementById('uploadPreview');
            if (previewDiv) {
                previewDiv.innerHTML = `
                    <div style="background: #e7f3ff; padding: 20px; border-radius: 8px; margin-top: 15px;">
                        <h4 style="color: #0056b3; margin-bottom: 15px;">📝 Template Instructions</h4>
                        <div style="display: flex; align-items: start; gap: 15px; margin-bottom: 15px;">
                            <span style="font-size: 2em;">✅</span>
                            <div>
                                <p><strong>Template downloaded successfully!</strong></p>
                                <p>Please open the template file and:</p>
                            </div>
                        </div>
                        
                        <ol style="margin: 15px 0; padding-left: 20px;">
                            <li style="margin-bottom: 8px;">Fill in the <strong>Score</strong> column for each student (0-100)</li>
                            <li style="margin-bottom: 8px;">Do not change the <strong>Email</strong> column values</li>
                            <li style="margin-bottom: 8px;">Name and Class columns can be edited if needed</li>
                            <li style="margin-bottom: 8px;">Save the file</li>
                            <li style="margin-bottom: 8px;">Select the subject from dropdown in admin panel</li>
                            <li style="margin-bottom: 8px;">Upload the filled file</li>
                        </ol>
                        
                        <div style="margin-top: 20px; padding: 15px; background: #d1ecf1; border-radius: 8px; border-left: 4px solid #17a2b8;">
                            <strong>💡 Pro Tip:</strong> The system matches students by email address. 
                            Make sure emails in your file match the ones in the database.
                            New students will be created automatically if email is not found.
                        </div>
                    </div>
                `;
            }
        } else {
            const errorData = await response.json();
            showMessage('❌ Error: ' + errorData.error, 'error');
        }
    } catch (error) {
        showMessage('❌ Download failed: ' + error.message, 'error');
    }
}

// ==================== OVERALL PERFORMANCE ====================
async function loadOverallPerformance() {
    try {
        const response = await fetch(`${API_BASE}/admin/overall-performance`);
        const performanceData = await response.json();
        
        updatePerformanceOverview(performanceData);
        createOverallPerformanceChart(performanceData);
        
        // Update average performance stat
        if (performanceData.length > 0) {
            const totalPercentage = performanceData.reduce((sum, student) => {
                return sum + (student.overall_percentage || 0);
            }, 0);
            
            const avgPerformance = Math.round(totalPercentage / performanceData.length);
            const avgPerfElement = document.getElementById('avgPerformance');
            if (avgPerfElement) {
                avgPerfElement.textContent = avgPerformance + '%';
            }
        }
        
    } catch (error) {
        console.error('Failed to load overall performance:', error);
        showMessage('Error loading performance data: ' + error.message, 'error');
    }
}

function createOverallPerformanceChart(performanceData) {
    const ctx = document.getElementById('overallPerformanceChart')?.getContext('2d');
    
    if (!ctx) return;
    
    if (overallChart) {
        overallChart.destroy();
    }
    
    if (!performanceData || performanceData.length === 0) {
        overallChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['No Data'],
                datasets: [{
                    label: 'Overall Percentage',
                    data: [0],
                    backgroundColor: 'rgba(200, 200, 200, 0.8)',
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                    title: {
                        display: true,
                        text: 'No performance data available',
                        color: '#666'
                    }
                }
            }
        });
        return;
    }
    
    const students = performanceData.map(student => student.student_name);
    const overallScores = performanceData.map(student => student.overall_percentage || 0);
    
    // Create gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(102, 126, 234, 0.8)');
    gradient.addColorStop(1, 'rgba(118, 75, 162, 0.8)');
    
    overallChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: students,
            datasets: [{
                label: 'Overall Percentage',
                data: overallScores,
                backgroundColor: gradient,
                borderColor: 'rgba(102, 126, 234, 1)',
                borderWidth: 2,
                borderRadius: 8,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    padding: 12,
                    callbacks: {
                        label: function(context) {
                            const student = performanceData[context.dataIndex];
                            return [
                                `Student: ${student.student_name}`,
                                `Class: ${student.class_name}`,
                                `Percentage: ${student.overall_percentage}%`,
                                `Grade: ${student.overall_grade}`,
                                `Subjects: ${student.subject_count}`
                            ];
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    grid: { color: 'rgba(0, 0, 0, 0.1)' },
                    ticks: {
                        callback: function(value) {
                            return value + '%';
                        }
                    },
                    title: {
                        display: true,
                        text: 'Overall Percentage'
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: {
                        maxRotation: 45,
                        minRotation: 45,
                        callback: function(value, index) {
                            const name = students[index];
                            return name.length > 10 ? name.substring(0, 8) + '...' : name;
                        }
                    }
                }
            }
        }
    });
}

function updatePerformanceOverview(performanceData) {
    const overviewDiv = document.getElementById('performanceOverview');
    if (!overviewDiv) return;
    
    overviewDiv.innerHTML = '';
    
    if (performanceData.length === 0) {
        overviewDiv.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #666;">
                <div style="font-size: 3em; margin-bottom: 10px;">📊</div>
                <h3>No Performance Data Available</h3>
                <p>Upload marks using Excel to see student performance.</p>
                <button onclick="showSection('upload')" style="margin-top: 20px; padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 5px; cursor: pointer;">
                    📤 Upload Marks Now
                </button>
            </div>
        `;
        return;
    }
    
    performanceData.forEach(student => {
        const card = document.createElement('div');
        card.className = 'subject-item';
        card.style.cursor = 'pointer';
        card.onclick = () => showStudentDetails(student.student_id);
        
        let badgeClass = 'performance-badge ';
        const percentage = student.overall_percentage || 0;
        
        if (percentage >= 90) badgeClass += 'badge-excellent';
        else if (percentage >= 80) badgeClass += 'badge-very-good';
        else if (percentage >= 70) badgeClass += 'badge-good';
        else if (percentage >= 60) badgeClass += 'badge-average';
        else badgeClass += 'badge-needs-improvement';
        
        card.innerHTML = `
            <div>
                <strong>${student.student_name}</strong>
                <div>Class: ${student.class_name}</div>
                <small style="color: #666;">ID: ${student.student_id}</small>
            </div>
            <div style="text-align: right;">
                <div style="font-size: 1.2em; font-weight: bold; color: #667eea;">${percentage}%</div>
                <span class="${badgeClass}">${student.overall_grade || 'N/A'}</span>
                <div style="margin-top: 5px; font-size: 0.8em; color: #666;">
                    ${student.subject_count || 0} subjects
                </div>
                <div style="margin-top: 5px; font-size: 0.8em; color: #999;">
                    Click for details
                </div>
            </div>
        `;
        
        overviewDiv.appendChild(card);
    });
}

async function showStudentDetails(studentId) {
    try {
        const [performanceRes, studentRes] = await Promise.all([
            fetch(`${API_BASE}/student/performance/${studentId}`),
            fetch(`${API_BASE}/admin/students`)
        ]);
        
        const performanceData = await performanceRes.json();
        const students = await studentRes.json();
        
        const student = students.find(s => s.id == studentId);
        if (!student) return;
        
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.style.display = 'flex';
        
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h2>👨‍🎓 ${student.name} - Performance Details</h2>
                    <button class="modal-close" onclick="this.parentElement.parentElement.remove()">×</button>
                </div>
                
                <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin: 15px 0;">
                    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                        <div>
                            <strong>Email:</strong><br>
                            ${student.email}
                        </div>
                        <div>
                            <strong>Class:</strong><br>
                            ${student.class_name}
                        </div>
                    </div>
                </div>
                
                <div style="text-align: center; margin: 20px 0; padding: 20px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 10px; color: white;">
                    <div style="font-size: 2.5em; margin-bottom: 5px;">
                        ${performanceData.summary?.overall_percentage || 0}%
                    </div>
                    <span class="performance-badge ${getBadgeClass(performanceData.summary?.overall_grade || 'N/A')}" 
                          style="font-size: 1.1em; padding: 8px 20px;">
                        ${performanceData.summary?.overall_grade || 'N/A'}
                    </span>
                </div>
                
                <h3 style="color: #667eea; margin-bottom: 15px;">📊 Subject-wise Performance</h3>
                <div style="max-height: 300px; overflow-y: auto;">
                    ${performanceData.performances && performanceData.performances.length > 0 
                        ? performanceData.performances.map(perf => `
                            <div style="background: white; padding: 15px; margin-bottom: 10px; border-radius: 8px; border-left: 4px solid #667eea;">
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <div>
                                        <strong>${perf.subject_name}</strong><br>
                                        <small style="color: #666;">${perf.score}/${perf.max_score} • ${perf.percentage}%</small>
                                    </div>
                                    <span class="performance-badge ${getBadgeClass(perf.grade)}">
                                        ${perf.grade}
                                    </span>
                                </div>
                                <div style="margin-top: 10px; font-size: 0.85em; color: #666;">
                                    <small>Date: ${perf.date_recorded || 'N/A'}</small>
                                </div>
                            </div>
                        `).join('')
                        : '<div style="text-align: center; padding: 20px; color: #666;">No performance data available</div>'
                    }
                </div>
                
                <button onclick="this.parentElement.parentElement.remove()" 
                        style="width: 100%; padding: 12px; background: #667eea; color: white; border: none; border-radius: 8px; cursor: pointer; margin-top: 20px; font-weight: bold;">
                    Close
                </button>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });
    } catch (error) {
        showMessage('Failed to load student details: ' + error.message, 'error');
    }
}

// ==================== UI HELPERS ====================
function showSection(sectionId) {
    document.querySelectorAll('.dashboard-section').forEach(section => {
        section.style.display = 'none';
    });
    
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    const section = document.getElementById(sectionId);
    if (section) {
        section.style.display = 'block';
    }
    
    event.currentTarget.classList.add('active');
    
    // If showing dashboard, refresh the performance data
    if (sectionId === 'dashboard') {
        loadDashboardPerformance();
        loadRecentActivities();
    }
}

function showAddStudentForm() {
    const form = document.getElementById('addStudentForm');
    if (form) form.style.display = 'block';
}

function hideAddStudentForm() {
    const form = document.getElementById('addStudentForm');
    if (form) {
        form.style.display = 'none';
        document.getElementById('studentName').value = '';
        document.getElementById('studentEmail').value = '';
        document.getElementById('studentClass').value = '';
    }
}

function showAddMaterialForm() {
    const form = document.getElementById('addMaterialForm');
    if (form) form.style.display = 'block';
}

function hideAddMaterialForm() {
    const form = document.getElementById('addMaterialForm');
    if (form) {
        form.style.display = 'none';
        document.getElementById('materialSubject').value = '';
        document.getElementById('materialTitle').value = '';
        document.getElementById('materialDescription').value = '';
        document.getElementById('materialFile').value = '';
        const fileName = document.getElementById('fileName');
        if (fileName) fileName.textContent = '';
    }
}

function showMessage(message, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    messageDiv.textContent = message;
    document.body.appendChild(messageDiv);
    
    setTimeout(() => {
        messageDiv.remove();
    }, 4000);
}

function refreshAllData() {
    loadStudents();
    loadStudyMaterials();
    loadDashboardPerformance();
    loadOverallPerformance();
    loadRecentActivities();  // Refresh activities too
    updateStats();
}

async function logout() {
    try {
        localStorage.removeItem('user_type');
        localStorage.removeItem('user_name');
        localStorage.removeItem('user_id');
        
        await fetch(`${API_BASE}/logout`);
        window.location.href = 'index.html';
    } catch (error) {
        console.error('Logout failed:', error);
        window.location.href = 'index.html';
    }
}

// ==================== CRUD OPERATIONS ====================
async function editStudent(studentId, name, email, className) {
    const newName = prompt('Enter new name:', name);
    const newEmail = prompt('Enter new email:', email);
    const newClass = prompt('Enter new class:', className);
    
    if (newName && newEmail && newClass) {
        try {
            const response = await fetch(`${API_BASE}/admin/students/${studentId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: newName,
                    email: newEmail,
                    class_name: newClass
                })
            });
            
            if (response.ok) {
                showMessage('✅ Student updated successfully!', 'success');
                refreshAllData();
            } else {
                showMessage('❌ Error updating student', 'error');
            }
        } catch (error) {
            showMessage('❌ Failed to update student: ' + error.message, 'error');
        }
    }
}

async function deleteStudent(studentId) {
    if (!confirm('Are you sure you want to delete this student? This will also delete their performance records.')) return;
    
    try {
        const response = await fetch(`${API_BASE}/admin/students/${studentId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            showMessage('✅ Student deleted successfully!', 'success');
            refreshAllData();
        } else {
            showMessage('❌ Error deleting student', 'error');
        }
    } catch (error) {
        showMessage('❌ Failed to delete student: ' + error.message, 'error');
    }
}

async function deleteStudyMaterial(materialId) {
    if (!confirm('Are you sure you want to delete this study material?')) return;
    
    try {
        const response = await fetch(`${API_BASE}/admin/study-materials/${materialId}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            showMessage('✅ Study material deleted successfully!', 'success');
            refreshAllData();
        } else {
            showMessage('❌ Error deleting material', 'error');
        }
    } catch (error) {
        showMessage('❌ Failed to delete material: ' + error.message, 'error');
    }
}

function getBadgeClass(grade) {
    switch(grade) {
        case 'EXCELLENT': return 'badge-excellent';
        case 'VERY GOOD': return 'badge-very-good';
        case 'GOOD': return 'badge-good';
        case 'AVERAGE': return 'badge-average';
        case 'NEEDS IMPROVEMENT': return 'badge-needs-improvement';
        default: return '';
    }
}