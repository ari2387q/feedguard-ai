"""Evaluate FeedGuard ML models on held-out test data and edge cases."""

import joblib
from datasets import load_dataset
from sklearn.metrics import classification_report, confusion_matrix, brier_score_loss, roc_auc_score


def evaluate_toxic() -> None:
    model = joblib.load("toxic_model.pkl")
    vectorizer = joblib.load("vectorizer_toxic.pkl")

    train_ds = load_dataset("cardiffnlp/tweet_eval", "offensive", split="train")
    test_ds = load_dataset("cardiffnlp/tweet_eval", "offensive", split="test")

    train_texts = set(t.strip() for t in train_ds["text"])
    test_texts = [t.strip() for t in test_ds["text"]]
    overlap = sum(1 for t in test_texts if t in train_texts)

    X_test = vectorizer.transform(test_ds["text"])
    y_test = list(test_ds["label"])
    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1]

    print("=== Toxic Model Evaluation (tweet_eval offensive test split) ===")
    print(f"Train size: {len(train_ds)}, Test size: {len(test_ds)}, Train/Test exact duplicates: {overlap}")
    print("Confusion Matrix (rows=true [0=CLEAN,1=TOXIC], cols=pred):")
    print(confusion_matrix(y_test, y_pred))
    print(classification_report(y_test, y_pred, target_names=["CLEAN", "TOXIC"]))
    print(f"ROC-AUC: {roc_auc_score(y_test, y_prob):.4f}")
    print(f"Brier Score (calibration, lower=better): {brier_score_loss(y_test, y_prob):.4f}")


def evaluate_spam_sanity() -> None:
    model = joblib.load("spam_model.pkl")
    vectorizer = joblib.load("vectorizer.pkl")
    samples = [
        "WIN FREE CRYPTO CLICK HERE NOW!!!",
        "Claim your free $SOL airdrop at bit.ly/xyz!!",
        "DM me for guaranteed 100x crypto signals",
        "Hey are we still meeting tomorrow for lunch?",
        "Just finished watching the game, what a match!",
    ]
    print("\n=== Spam Model Sanity Check (X/Twitter-style samples) ===")
    for s in samples:
        vec = vectorizer.transform([s])
        pred = model.predict(vec)[0]
        prob = max(model.predict_proba(vec)[0]) * 100
        label = "SPAM" if pred == 1 else "HAM"
        print(f"  {label} ({prob:.1f}%): {s}")


if __name__ == "__main__":
    evaluate_toxic()
    evaluate_spam_sanity()
