from dotenv import load_dotenv
load_dotenv()

import requests
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from routes.evaluate import evaluate_bp
from routes.status import status_bp
from routes.report import report_bp
from routes.download import download_bp
from routes.webhook import webhook_bp
from routes.pr_results import pr_results_bp

import os

os.environ["OLLAMA_API_BASE"] = "http://localhost:11434"


def create_app():
    app = Flask(__name__, static_folder="../frontend", static_url_path="")
    CORS(app) # Enable CORS for all routes

    app.register_blueprint(evaluate_bp)
    app.register_blueprint(status_bp)
    app.register_blueprint(report_bp)
    app.register_blueprint(download_bp)
    app.register_blueprint(webhook_bp)
    app.register_blueprint(pr_results_bp)

    # Initialize PR results database
    from data import pr_store
    pr_store.init_db()

    @app.route("/", methods=["GET"])
    def index():
        return send_from_directory(app.static_folder, "index.html")

    @app.route("/api/health", methods=["GET"])
    def health():
        ollama_status = "unreachable"
        prometheus_model = "not_found"
        
        try:
            res = requests.get("http://localhost:11434/api/tags", timeout=3)
            if res.status_code == 200:
                ollama_status = "ok"
                models = res.json().get("models", [])
                for m in models:
                    if "vicgalle/prometheus-7b-v2.0" in m.get("name", ""):
                        prometheus_model = "loaded"
                        break
        except requests.RequestException:
            pass
            
        return jsonify({
            "flask": "ok",
            "ollama": ollama_status,
            "prometheus_model": prometheus_model
        }), 200

    return app

if __name__ == "__main__":
    app = create_app()
    app.run(host="0.0.0.0", port=5000, debug=True)
