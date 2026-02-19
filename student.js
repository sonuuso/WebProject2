const API_BASE = 'http://localhost:5000/api';
let currentStudentId = null;
let performanceChart = null;

document.addEventListener('DOMContentLoaded', function() {
    checkStudentAuth();
    
    // Add refresh button event listener
    const refreshBtn = document.getElementById('refreshPerformanceBtn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', function() {
            loadPerformance();
            showMessage('🔄 Refreshing performance data...', 'info');
        });
    }
});

async function checkStudentAuth() {
    const userType = localStorage.getItem('user_type');
    const userName = localStorage.getItem('user_name');
    const userId = localStorage.getItem('user_id');
    
    if (userType === 'student' && userId) {
        currentStudentId = userId;
        document.getElementById('userName').textContent = userName;
        loadStudentData();
    } else {
        try {
            const response = await fetch(`${API_BASE}/check-auth`);
            const data = await response.json();
            
            if (data.authenticated && data.user_type === 'student') {
                currentStudentId = data.user_id;
                document.getElementById('userName').textContent = data.user_name;
                loadStudentData();
            } else {
                window.location.href = 'index.html';
            }
        } catch (error) {
            console.error('Student auth check failed:', error);
            window.location.href = 'index.html';
        }
    }
}

async function loadStudentData() {
    // Load performance data only
    await loadPerformance();
    await loadPerformancePrediction();
    // DO NOT load study materials here
}

async function loadPerformance() {
    try {
        showMessage('🔄 Loading performance data...', 'info');
        
        const response = await fetch(`${API_BASE}/student/performance/${currentStudentId}`);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        console.log('Performance data loaded:', data); // Debug log
        
        // Update summary stats
        if (data.summary) {
            document.getElementById('overallPercentage').textContent = data.summary.overall_percentage + '%';
            document.getElementById('averageScore').textContent = data.summary.average_score;
            document.getElementById('totalSubjects').textContent = data.summary.total_subjects;
            
            // Add more detailed stats
            const statsGrid = document.getElementById('performanceStats');
            if (statsGrid.children.length === 3) {
                // Add extra stats card
                const extraStat = document.createElement('div');
                extraStat.className = 'stat-card';
                extraStat.innerHTML = `
                    <div class="stat-number">${data.summary.overall_grade || 'N/A'}</div>
                    <div class="stat-label">Overall Grade</div>
                `;
                statsGrid.appendChild(extraStat);
            }
        }
        
        // Update subject list with more details
        const subjectList = document.getElementById('subjectPerformanceList');
        subjectList.innerHTML = '';
        
        if (data.performances && data.performances.length > 0) {
            data.performances.forEach(perf => {
                const subjectItem = document.createElement('div');
                subjectItem.className = 'subject-item';
                subjectItem.style.cursor = 'pointer';
                subjectItem.onclick = () => showSubjectDetails(perf.subject_id);
                
                let badgeClass = 'performance-badge ';
                switch(perf.grade) {
                    case 'EXCELLENT': badgeClass += 'badge-excellent'; break;
                    case 'VERY GOOD': badgeClass += 'badge-very-good'; break;
                    case 'GOOD': badgeClass += 'badge-good'; break;
                    case 'AVERAGE': badgeClass += 'badge-average'; break;
                    case 'NEEDS IMPROVEMENT': badgeClass += 'badge-needs-improvement'; break;
                }
                
                // Create progress bar
                const progressWidth = Math.min(perf.percentage, 100);
                
                subjectItem.innerHTML = `
                    <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                            <strong>${perf.subject_name}</strong>
                            <span style="font-weight: bold; color: #667eea;">${perf.percentage}%</span>
                        </div>
                        
                        <div style="margin-bottom: 5px; font-size: 0.9em;">
                            <span style="color: #666;">Score: ${perf.score}/${perf.max_score || 100}</span>
                            <span style="margin-left: 15px; color: #666;">Date: ${perf.date_recorded || 'N/A'}</span>
                        </div>
                        
                        <div class="progress-bar" style="margin: 5px 0;">
                            <div class="progress-fill" style="width: ${progressWidth}%"></div>
                        </div>
                    </div>
                    <div style="text-align: right; margin-left: 15px;">
                        <span class="${badgeClass}">${perf.grade}</span>
                        <div style="margin-top: 5px; font-size: 0.8em; color: #666;">
                            Click for details
                        </div>
                    </div>
                `;
                
                subjectList.appendChild(subjectItem);
            });
            
            showMessage('✅ Performance data loaded successfully!', 'success');
        } else {
            // Show message if no data
            subjectList.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #666;">
                    <div style="font-size: 3em; margin-bottom: 10px;">📊</div>
                    <h3>No Performance Data Found</h3>
                    <p>Your marks haven't been uploaded yet. Please contact your teacher.</p>
                    <p><small>Excel uploaded data will appear here once processed.</small></p>
                    <button onclick="loadPerformance()" style="margin-top: 20px; padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 5px; cursor: pointer;">
                        🔄 Check Again
                    </button>
                </div>
            `;
            
            showMessage('⚠️ No performance data found. Marks may not be uploaded yet.', 'warning');
        }
        
        createPerformanceChart(data.performances);
        
    } catch (error) {
        console.error('Failed to load performance:', error);
        
        // Show user-friendly error message
        const subjectList = document.getElementById('subjectPerformanceList');
        subjectList.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #dc3545;">
                <div style="font-size: 3em; margin-bottom: 10px;">⚠️</div>
                <h3>Error Loading Performance Data</h3>
                <p>${error.message}</p>
                <p><small>This could be because:</small></p>
                <ul style="text-align: left; margin: 15px auto; max-width: 300px;">
                    <li>Excel data not uploaded yet</li>
                    <li>Server connection issue</li>
                    <li>No marks assigned to your account</li>
                </ul>
                <button onclick="loadPerformance()" style="margin-top: 20px; padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 5px; cursor: pointer;">
                    🔄 Retry
                </button>
            </div>
        `;
        
        showMessage('❌ Error loading performance data: ' + error.message, 'error');
    }
}

function createPerformanceChart(performances) {
    const ctx = document.getElementById('performanceChart').getContext('2d');
    
    if (performanceChart) {
        performanceChart.destroy();
    }
    
    if (!performances || performances.length === 0) {
        // Create empty chart with message
        performanceChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['No Data'],
                datasets: [{
                    label: 'Marks',
                    data: [0],
                    backgroundColor: 'rgba(200, 200, 200, 0.8)',
                    borderColor: 'rgba(200, 200, 200, 1)',
                    borderWidth: 2,
                    borderRadius: 8,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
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
    
    const subjects = performances.map(p => p.subject_name);
    const scores = performances.map(p => p.score);
    const percentages = performances.map(p => p.percentage);
    
    // Create gradient for chart
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(102, 126, 234, 0.8)');
    gradient.addColorStop(1, 'rgba(118, 75, 162, 0.8)');
    
    performanceChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: subjects,
            datasets: [{
                label: 'Marks',
                data: scores,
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
                            const perf = performances[context.dataIndex];
                            return [
                                `Subject: ${perf.subject_name}`,
                                `Score: ${perf.score}/${perf.max_score}`,
                                `Percentage: ${perf.percentage}%`,
                                `Grade: ${perf.grade}`,
                                `Date: ${perf.date_recorded || 'N/A'}`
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
                    title: {
                        display: true,
                        text: 'Marks (out of 100)'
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

// New function to show subject details
async function showSubjectDetails(subjectId) {
    try {
        showMessage('🔄 Loading subject details...', 'info');
        
        const response = await fetch(`${API_BASE}/student/subject-performance/${currentStudentId}/${subjectId}`);
        const data = await response.json();
        
        if (response.ok) {
            // Create modal or show in existing section
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.style.display = 'flex';
            
            const badgeClass = getBadgeClass(data.grade);
            const isAboveAverage = data.score > data.comparison.class_average;
            
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h2>📊 ${data.subject_name} - Performance Analysis</h2>
                        <button class="modal-close" onclick="this.parentElement.parentElement.remove()">×</button>
                    </div>
                    
                    <div style="text-align: center; margin: 20px 0; padding: 20px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 10px; color: white;">
                        <div style="font-size: 2.5em; margin-bottom: 5px;">${data.percentage}%</div>
                        <span class="performance-badge ${badgeClass}" style="font-size: 1.1em; padding: 8px 20px;">${data.grade}</span>
                        <div style="margin-top: 10px; font-size: 0.9em;">
                            ${data.student_name} • ${data.class_name}
                        </div>
                    </div>
                    
                    <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin: 15px 0;">
                        <h3 style="color: #667eea; margin-bottom: 15px;">📈 Score Details</h3>
                        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
                            <div style="background: white; padding: 15px; border-radius: 8px; text-align: center;">
                                <div style="font-size: 1.2em; font-weight: bold; color: #667eea;">${data.score}</div>
                                <div style="font-size: 0.9em; color: #666;">Your Score</div>
                            </div>
                            <div style="background: white; padding: 15px; border-radius: 8px; text-align: center;">
                                <div style="font-size: 1.2em; font-weight: bold; color: #667eea;">${data.max_score}</div>
                                <div style="font-size: 0.9em; color: #666;">Max Score</div>
                            </div>
                        </div>
                        <div style="margin-top: 15px; padding: 10px; background: #e7f3ff; border-radius: 8px;">
                            <strong>Date Recorded:</strong> ${data.date_recorded}
                        </div>
                    </div>
                    
                    <div style="background: ${isAboveAverage ? '#d4edda' : '#f8d7da'}; padding: 20px; border-radius: 10px; margin: 15px 0; color: ${isAboveAverage ? '#155724' : '#721c24'};">
                        <h3 style="margin-bottom: 15px;">🏆 Class Comparison</h3>
                        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px;">
                            <div style="background: rgba(255, 255, 255, 0.5); padding: 15px; border-radius: 8px; text-align: center;">
                                <div style="font-size: 1.5em; font-weight: bold;">${data.comparison.class_rank || 'N/A'}</div>
                                <div style="font-size: 0.9em;">Your Rank</div>
                            </div>
                            <div style="background: rgba(255, 255, 255, 0.5); padding: 15px; border-radius: 8px; text-align: center;">
                                <div style="font-size: 1.5em; font-weight: bold;">${data.comparison.total_students_in_class}</div>
                                <div style="font-size: 0.9em;">Total Students</div>
                            </div>
                        </div>
                        <div style="margin-top: 15px; padding: 10px; background: rgba(255, 255, 255, 0.3); border-radius: 8px; text-align: center;">
                            <strong>Class Average:</strong> ${data.comparison.class_average}%
                            <div style="margin-top: 5px; font-size: 1.1em; font-weight: bold;">
                                ${isAboveAverage ? '✅ Above Average' : '⚠️ Below Average'}
                            </div>
                        </div>
                    </div>
                    
                    <div style="background: #fff3cd; padding: 20px; border-radius: 10px; margin: 15px 0; color: #856404;">
                        <h3 style="margin-bottom: 15px;">📝 Personalized Improvement Tips</h3>
                        <ul style="padding-left: 20px; margin: 10px 0;">
                            ${data.improvement_tips.map(tip => `<li style="margin-bottom: 8px; padding-left: 5px;">${tip}</li>`).join('')}
                        </ul>
                        <div style="margin-top: 15px; padding: 10px; background: rgba(255, 255, 255, 0.3); border-radius: 8px; font-size: 0.9em;">
                            💡 <strong>Tip:</strong> Focus on one improvement area at a time for best results.
                        </div>
                    </div>
                    
                    <div style="display: flex; gap: 10px; margin-top: 20px;">
                        <button onclick="this.parentElement.parentElement.remove()" 
                                style="flex: 1; padding: 12px; background: #667eea; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: bold;">
                            Close
                        </button>
                        <button onclick="loadPerformance()" 
                                style="flex: 1; padding: 12px; background: #28a745; color: white; border: none; border-radius: 8px; cursor: pointer;">
                            🔄 Refresh All Data
                        </button>
                    </div>
                </div>
            `;
            
            document.body.appendChild(modal);
            
            // Close modal when clicking outside
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.remove();
                }
            });
            
            showMessage('✅ Subject details loaded!', 'success');
        } else {
            showMessage('❌ Error loading subject details: ' + data.error, 'error');
        }
    } catch (error) {
        showMessage('❌ Failed to load subject details: ' + error.message, 'error');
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

async function loadStudyMaterials() {
    try {
        const response = await fetch(`${API_BASE}/student/study-materials`);
        const materials = await response.json();
        
        const materialsGrid = document.getElementById('materialsGrid');
        materialsGrid.innerHTML = '';
        
        if (materials.length === 0) {
            materialsGrid.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #666; grid-column: 1 / -1;">
                    <div style="font-size: 3em; margin-bottom: 10px;">📚</div>
                    <h3>No Study Materials Available</h3>
                    <p>Study materials haven't been uploaded yet.</p>
                    <p><small>Check back later or contact your teacher.</small></p>
                </div>
            `;
            return;
        }
        
        materials.forEach(material => {
            const card = document.createElement('div');
            card.className = 'material-card';
            
            let downloadSection = '';
            if (material.file_path && material.file_path !== '') {
                downloadSection = `
                    <div class="material-actions">
                        <a href="${API_BASE}/download-material/${material.file_path}" 
                           class="btn-download" download>
                            📥 Download Material
                        </a>
                    </div>
                `;
            }
            
            card.innerHTML = `
                <div class="subject">${material.subject_name}</div>
                <h3>${material.title}</h3>
                <p>${material.description}</p>
                <div class="material-meta">
                    <small>Uploaded: ${material.upload_date}</small>
                </div>
                ${downloadSection}
            `;
            
            materialsGrid.appendChild(card);
        });
    } catch (error) {
        console.error('Failed to load study materials:', error);
        showMessage('Error loading study materials: ' + error.message, 'error');
    }
}

async function loadPerformancePrediction() {
    try {
        const response = await fetch(`${API_BASE}/predict-performance/${currentStudentId}`);
        const predictions = await response.json();
        
        const predictionSection = document.getElementById('predictionSection');
        predictionSection.innerHTML = '';
        
        if (predictions.error) {
            predictionSection.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #666; grid-column: 1 / -1;">
                    <div style="font-size: 3em; margin-bottom: 10px;">🔮</div>
                    <h3>No Predictions Available</h3>
                    <p>Need more performance data for accurate predictions.</p>
                    <p><small>Predictions will appear after marks are uploaded.</small></p>
                </div>
            `;
            return;
        }
        
        predictions.forEach(pred => {
            const card = document.createElement('div');
            card.className = 'prediction-card';
            
            let badgeClass = 'performance-badge ';
            let confidenceDot = '';
            let improvementTips = '';
            
            switch(pred.grade) {
                case 'EXCELLENT': 
                    badgeClass += 'badge-excellent';
                    confidenceDot = 'high';
                    improvementTips = `
                        <ul>
                            <li>Maintain current study pace</li>
                            <li>Explore advanced topics</li>
                            <li>Help peers with learning</li>
                        </ul>
                    `;
                    break;
                case 'VERY GOOD': 
                    badgeClass += 'badge-very-good';
                    confidenceDot = 'high';
                    improvementTips = `
                        <ul>
                            <li>Focus on weak areas</li>
                            <li>Practice advanced problems</li>
                            <li>Review complex concepts</li>
                        </ul>
                    `;
                    break;
                case 'GOOD': 
                    badgeClass += 'badge-good';
                    confidenceDot = 'medium';
                    improvementTips = `
                        <ul>
                            <li>Regular practice sessions</li>
                            <li>Focus on fundamentals</li>
                            <li>Solve more exercises</li>
                        </ul>
                    `;
                    break;
                case 'AVERAGE': 
                    badgeClass += 'badge-average';
                    confidenceDot = 'medium';
                    improvementTips = `
                        <ul>
                            <li>Daily practice required</li>
                            <li>Review basic concepts</li>
                            <li>Seek help when needed</li>
                        </ul>
                    `;
                    break;
                case 'NEEDS IMPROVEMENT': 
                    badgeClass += 'badge-needs-improvement';
                    confidenceDot = 'low';
                    improvementTips = `
                        <ul>
                            <li>Intensive practice needed</li>
                            <li>Focus on core concepts</li>
                            <li>Regular revision sessions</li>
                        </ul>
                    `;
                    break;
            }
            
            card.innerHTML = `
                <div class="prediction-header">
                    <h3>${pred.subject_name}</h3>
                    <span class="${badgeClass}">${pred.grade}</span>
                </div>
                <div class="prediction-percentage">${pred.predicted_score}%</div>
                <div class="confidence-indicator">
                    <div class="confidence-dot ${confidenceDot}"></div>
                    <span>Confidence: ${pred.confidence}</span>
                </div>
                <div class="improvement-tips">
                    <h4>📝 Improvement Plan:</h4>
                    ${improvementTips}
                </div>
            `;
            
            predictionSection.appendChild(card);
        });
        
    } catch (error) {
        console.error('Failed to load predictions:', error);
        showMessage('Error loading predictions: ' + error.message, 'error');
    }
}

function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll('.dashboard-section').forEach(section => {
        section.style.display = 'none';
    });
    
    // Remove active class from all nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Show selected section and set active nav item
    document.getElementById(sectionId).style.display = 'block';
    event.currentTarget.classList.add('active');
    
    // Load study materials ONLY when Materials tab is clicked
    if (sectionId === 'materials') {
        loadStudyMaterials();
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

async function logout() {
    try {
        localStorage.removeItem('user_type');
        localStorage.removeItem('user_name');
        localStorage.removeItem('user_id');
        localStorage.removeItem('student_id');
        
        await fetch(`${API_BASE}/logout`);
        window.location.href = 'index.html';
    } catch (error) {
        console.error('Logout failed:', error);
        window.location.href = 'index.html';
    }
}

// Function to check if there's new data
function checkForNewData() {
    // Check every 30 seconds for new data
    setInterval(async () => {
        try {
            const response = await fetch(`${API_BASE}/student/performance/${currentStudentId}`);
            if (response.ok) {
                // You could add logic here to notify user of new data
                console.log('Periodic check for new data...');
            }
        } catch (error) {
            console.log('Periodic check failed:', error);
        }
    }, 30000); // 30 seconds
}

// Start checking for new data when page loads
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(checkForNewData, 10000); // Start after 10 seconds
});