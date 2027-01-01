import re
from fastapi import FastAPI
import joblib
from pydantic import BaseModel,Field
from fastapi.middleware.cors import CORSMiddleware
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
try:
    model = joblib.load('spam_model.pkl')
    vectorizer = joblib.load('vectorizer.pkl')
    model_toxic = joblib.load('toxic_model.pkl')
    vectorizer_toxic = joblib.load('vectorizer_toxic.pkl')
except FileNotFoundError as e:
    raise RuntimeError(f"Model file not found: {e}. Run the training notebook first.")

class Message(BaseModel):
    text: str=Field(..., min_length=1, max_length=2000)

def normalize_tweet(text: str) -> str:
    text = re.sub(r"https?://\S+", " <url> ", text)
    text = re.sub(r"@\w+", " <user> ", text)
    return re.sub(r"\s+", " ", text).strip()

@app.get("/")
def home():
    return {"message": "Spam Detector API is running"}

@app.post("/predict")
def predict(message:Message):
    text_tfidf = vectorizer.transform([message.text])
    prediction = model.predict(text_tfidf)[0]
    probability = model.predict_proba(text_tfidf)[0]
    label = "SPAM" if prediction == 1 else "HAM"
    confidence=round(max(probability)*100,1)
    return {"label":label,"confidence":confidence,"message": message.text}

@app.post("/predict-toxic")
def predict_toxic(message: Message):
    text_tfidf = vectorizer_toxic.transform([normalize_tweet(message.text)])
    prediction = model_toxic.predict(text_tfidf)[0]
    probability = model_toxic.predict_proba(text_tfidf)[0]
    label = "TOXIC" if prediction == 1 else "CLEAN"
    confidence = round(max(probability) * 100, 1)
    return {"label": label, "confidence": confidence}

@app.post("/predict-all")
def predict_all(message: Message):
    spam_tfidf = vectorizer.transform([message.text])
    spam_pred = model.predict(spam_tfidf)[0]
    spam_prob = model.predict_proba(spam_tfidf)[0]

    toxic_tfidf = vectorizer_toxic.transform([normalize_tweet(message.text)])
    toxic_pred = model_toxic.predict(toxic_tfidf)[0]
    toxic_prob = model_toxic.predict_proba(toxic_tfidf)[0]

    return {
        "spam": {
            "label": "SPAM" if spam_pred == 1 else "HAM",
            "confidence": round(max(spam_prob) * 100, 1),
        },
        "toxic": {
            "label": "TOXIC" if toxic_pred == 1 else "CLEAN",
            "confidence": round(max(toxic_prob) * 100, 1),
        },
    }
