const API_BASE = 'http://localhost:5000/api';

// Check authentication status on page load
document.addEventListener('DOMContentLoaded', function() {
    checkAuthStatus();
});

async function checkAuthStatus() {
    try {
        const response = await fetch(`${API_BASE}/check-auth`);
        const data = await response.json();
        
        console.log('Auth status check:', data);
        
        if (data.authenticated) {
            if (data.user_type === 'student') {
                window.location.href = 'student-dashboard.html';
            } else if (data.user_type === 'admin') {
                window.location.href = 'admin-dashboard.html';
            }
        }
    } catch (error) {
        console.error('Auth check failed:', error);
    }
}

// Login function
document.getElementById('loginForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const userType = document.getElementById('userType').value;
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    console.log('Login attempt:', { userType, email, password });
    
    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                user_type: userType,
                email: email,
                password: password
            })
        });
        
        const data = await response.json();
        
        console.log('Login response:', data);
        
        if (response.ok) {
            console.log('Login successful:', data);
            
            // Store user info in localStorage
            localStorage.setItem('user_type', data.user_type);
            localStorage.setItem('user_name', data.user_name);
            localStorage.setItem('user_id', data.user_id);
            
            if (data.user_type === 'student') {
                localStorage.setItem('student_id', data.student_id || data.user_id);
            }
            
            // Redirect based on user type
            if (data.user_type === 'student') {
                window.location.href = 'student-dashboard.html';
            } else if (data.user_type === 'admin') {
                window.location.href = 'admin-dashboard.html';
            }
        } else {
            showMessage(data.error, 'error');
        }
    } catch (error) {
        console.error('Login failed:', error);
        showMessage('Login failed. Please try again.', 'error');
    }
});

function showMessage(message, type) {
    const messageDiv = document.getElementById('loginMessage');
    messageDiv.textContent = message;
    messageDiv.className = `message ${type}`;
    setTimeout(() => {
        messageDiv.textContent = '';
        messageDiv.className = 'message';
    }, 5000);
}