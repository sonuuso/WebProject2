import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
import joblib
import os

class PerformancePredictor:
    def __init__(self):
        self.model = RandomForestRegressor(n_estimators=50, random_state=42)
        self.is_trained = False
    
    def train_model(self, performance_data):
        try:
            if len(performance_data) < 2:
                self.is_trained = False
                return False
            
            df = pd.DataFrame(performance_data)
            X = df[['student_id', 'subject_id']].values
            y = df['score'].values
            
            self.model.fit(X, y)
            self.is_trained = True
            return True
            
        except Exception as e:
            print(f"Error training model: {e}")
            self.is_trained = False
            return False
    
    def predict_performance(self, student_id, subject_id):
        try:
            if not self.is_trained:
                return self.fallback_prediction()
            
            features = np.array([[student_id, subject_id]])
            predicted_score = self.model.predict(features)[0]
            predicted_score = max(0, min(100, predicted_score))
            
            return {
                'predicted_score': round(predicted_score, 1),
                'grade': self.get_grade(predicted_score),
                'confidence': 'medium'
            }
            
        except Exception as e:
            print(f"Error predicting performance: {e}")
            return self.fallback_prediction()
    
    def fallback_prediction(self):
        return {
            'predicted_score': 75.0,
            'grade': "GOOD",
            'confidence': 'low',
            'note': 'Fallback prediction based on average performance'
        }
    
    def get_grade(self, score):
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