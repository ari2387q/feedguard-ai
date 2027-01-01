"""Retrain the FeedGuard toxicity classifier with class balancing and probability calibration."""

import re
import joblib
from datasets import load_dataset
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, classification_report, confusion_matrix, roc_auc_score


def normalize_tweet(text: str) -> str:
    text = re.sub(r"https?://\S+", " <url> ", text)
    text = re.sub(r"@\w+", " <user> ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def main() -> None:
    train_ds = load_dataset("cardiffnlp/tweet_eval", "offensive", split="train")
    val_ds = load_dataset("cardiffnlp/tweet_eval", "offensive", split="validation")
    test_ds = load_dataset("cardiffnlp/tweet_eval", "offensive", split="test")

    test_set = set(t.strip() for t in test_ds["text"])

    X_train, y_train = [], []
    seen = set()
    for split_ds in (train_ds, val_ds):
        for t, y in zip(split_ds["text"], split_ds["label"]):
            raw = t.strip()
            if raw in test_set or raw in seen:
                continue
            seen.add(raw)
            X_train.append(normalize_tweet(raw))
            y_train.append(y)

    X_test_raw = [normalize_tweet(t) for t in test_ds["text"]]
    y_test = list(test_ds["label"])

    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        max_features=20000,
        sublinear_tf=True,
        min_df=2,
    )
    X_train_vec = vectorizer.fit_transform(X_train)
    X_test_vec = vectorizer.transform(X_test_raw)

    base = LogisticRegression(class_weight="balanced", C=1.5, max_iter=1000)
    model = CalibratedClassifierCV(base, method="sigmoid", cv=5)
    model.fit(X_train_vec, y_train)

    y_pred = model.predict(X_test_vec)
    y_prob = model.predict_proba(X_test_vec)[:, 1]

    print("=== Retrained Toxic Model (tweet_eval offensive test split) ===")
    print("Confusion Matrix (rows=true [0=CLEAN,1=TOXIC], cols=pred):")
    print(confusion_matrix(y_test, y_pred))
    print(classification_report(y_test, y_pred, target_names=["CLEAN", "TOXIC"]))
    print(f"ROC-AUC: {roc_auc_score(y_test, y_prob):.4f}")
    print(f"Brier Score: {brier_score_loss(y_test, y_prob):.4f}")

    joblib.dump(model, "toxic_model.pkl")
    joblib.dump(vectorizer, "vectorizer_toxic.pkl")
    print("Saved retrained toxic_model.pkl and vectorizer_toxic.pkl")


if __name__ == "__main__":
    main()
