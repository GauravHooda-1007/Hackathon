import sys
import os

sys.path.insert(0, os.path.dirname(__file__))

try:
    import app as app_module
    
    # Call create_app() to get the Flask instance
    flask_app = app_module.create_app()
    
    print("All registered routes:")
    print("-" * 40)
    for rule in flask_app.url_map.iter_rules():
        print(f"  {list(rule.methods)} --> {rule.rule}")
    print("-" * 40)

except Exception as e:
    import traceback
    traceback.print_exc()
    print(f"Failed: {e}")