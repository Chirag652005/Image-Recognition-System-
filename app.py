import os
import uuid
from pathlib import Path

import cv2
import numpy as np
from flask import Flask, jsonify, render_template, request, url_for
from PIL import Image, UnidentifiedImageError
from tensorflow.keras.applications.mobilenet_v2 import (
    MobileNetV2, decode_predictions, preprocess_input
)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "static" / "uploads"
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
MAX_FILE_SIZE = 10 * 1024 * 1024

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_FILE_SIZE
app.config["UPLOAD_FOLDER"] = str(UPLOAD_DIR)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
_model = None


def get_model():
    """Load MobileNetV2 once. ImageNet weights download on first use."""
    global _model
    if _model is None:
        _model = MobileNetV2(weights="imagenet")
    return _model


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def prepare_image(file_storage):
    """Decode with OpenCV, convert BGR to RGB, and prepare a 224x224 tensor."""
    raw = np.frombuffer(file_storage.read(), np.uint8)
    file_storage.seek(0)
    image = cv2.imdecode(raw, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("The uploaded file is not a valid image.")

    image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    image = cv2.resize(image, (224, 224), interpolation=cv2.INTER_AREA)
    batch = np.expand_dims(image.astype(np.float32), axis=0)
    return preprocess_input(batch)


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/predict", methods=["POST"])
def predict():
    if "image" not in request.files:
        return jsonify(error="Please choose an image first."), 400

    uploaded = request.files["image"]
    if not uploaded or uploaded.filename == "":
        return jsonify(error="Please choose an image first."), 400

    if not allowed_file(uploaded.filename):
        return jsonify(error="Use a PNG, JPG, JPEG, or WEBP image."), 400

    try:
        # Verify the image before saving it.
        uploaded.stream.seek(0)
        with Image.open(uploaded.stream) as check:
            check.verify()
        uploaded.stream.seek(0)

        tensor = prepare_image(uploaded)
        predictions = get_model().predict(tensor, verbose=0)
        decoded = decode_predictions(predictions, top=5)[0]

        extension = uploaded.filename.rsplit(".", 1)[1].lower()
        safe_name = f"{uuid.uuid4().hex}.{extension}"
        destination = UPLOAD_DIR / safe_name
        uploaded.save(destination)

        results = [
            {
                "label": label.replace("_", " ").title(),
                "confidence": round(float(score) * 100, 2)
            }
            for _, label, score in decoded
        ]

        return jsonify(
            image_url=url_for("static", filename=f"uploads/{safe_name}"),
            predictions=results,
            best_match=results[0]
        )
    except (UnidentifiedImageError, ValueError):
        return jsonify(error="That file could not be read as an image. Try another one."), 400
    except Exception as exc:
        app.logger.exception("Prediction failed")
        return jsonify(error="The prediction could not be completed. Please try again."), 500


@app.errorhandler(413)
def file_too_large(_error):
    return jsonify(error="Image is too large. Maximum file size is 10 MB."), 413


if __name__ == "__main__":
    # For local development only. Use a production WSGI server when deploying.
    app.run(host="127.0.0.1", port=5000, debug=True)
