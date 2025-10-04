import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, accuracy_score
import numpy as np
import matplotlib.pyplot as plt
import sys


# Load dataset from JSON
import json
DATASET_PATH = 'cropdataset.json'
with open(DATASET_PATH, 'r') as f:
    data = json.load(f)
df = pd.DataFrame(data)


# Label encode crop names
le_crop = LabelEncoder()
df['crop_encoded'] = le_crop.fit_transform(df['label'])

# Enhanced suitability labeling (example thresholds, adjust per domain knowledge)
def label_suitability(row):
    n, p, k = row['N'], row['P'], row['K']
    if n > 12 and p > 6 and k > 6:
        return 'High'
    elif n > 8 and p > 4 and k > 4:
        return 'Medium'
    else:
        return 'Low'

df['suitability'] = df.apply(label_suitability, axis=1)

# Encode suitability for classification
le_suit = LabelEncoder()
df['suitability_encoded'] = le_suit.fit_transform(df['suitability'])


# Features and target
features = ['N', 'P', 'K', 'ph', 'soil_moisture', 'organic_matter', 'crop_encoded']
X = df[features]
y = df['suitability_encoded']

# Scale numeric features (except encoded crops)
scaler = StandardScaler()
X_scaled = X.copy()
num_features = ['N', 'P', 'K', 'ph', 'soil_moisture', 'organic_matter']
X_scaled[num_features] = scaler.fit_transform(X[num_features])

# Split data
X_train, X_test, y_train, y_test = train_test_split(X_scaled, y, test_size=0.2, random_state=42)

# Train model
model = RandomForestClassifier(n_estimators=150, random_state=42)
model.fit(X_train, y_train)

# Evaluate
y_pred = model.predict(X_test)
print('Accuracy:', accuracy_score(y_test, y_pred))
print(classification_report(y_test, y_pred, target_names=le_suit.classes_))

def plot_feature_importance(model, feature_names):
    importances = model.feature_importances_
    indices = np.argsort(importances)[::-1]
    plt.figure(figsize=(10,6))
    plt.title('Feature Importances')
    plt.bar(range(len(feature_names)), importances[indices], align='center')
    plt.xticks(range(len(feature_names)), [feature_names[i] for i in indices])
    plt.show()

# Uncomment to display feature importance plot
# plot_feature_importance(model, features)

def predict_suitability(N, P, K, ph, soil_moisture, organic_matter, crop_name):
    if crop_name not in le_crop.classes_:
        return f"Crop '{crop_name}' not found. Available crops: {list(le_crop.classes_)}"
    crop_encoded = le_crop.transform([crop_name])[0]
    input_df = pd.DataFrame([[N, P, K, ph, soil_moisture, organic_matter, crop_encoded]], columns=features)
    input_df[num_features] = scaler.transform(input_df[num_features])
    pred_encoded = model.predict(input_df)[0]
    pred_label = le_suit.inverse_transform([pred_encoded])[0]
    return pred_label

# Command-line usage: python crop_suitability.py N P K ph soil_moisture organic_matter crop_name
if __name__ == '__main__':
    if len(sys.argv) == 8:
        try:
            N = float(sys.argv[1])
            P = float(sys.argv[2])
            K = float(sys.argv[3])
            ph = float(sys.argv[4])
            soil_moisture = float(sys.argv[5])
            organic_matter = float(sys.argv[6])
            crop_name = sys.argv[7]
            result = predict_suitability(N, P, K, ph, soil_moisture, organic_matter, crop_name)
            print('Suitability:', result)
        except Exception as e:
            print('Error in input:', e)
    else:
        print('Usage: python crop_suitability.py N P K ph soil_moisture organic_matter crop_name')
        print('Example: python crop_suitability.py 15 7 8 7.0 20 3.0 rice')
