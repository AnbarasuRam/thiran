import os
import sys

os.environ["ADVISOR_NO_DEFAULT_APP"] = "1"
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, os.path.dirname(__file__))
