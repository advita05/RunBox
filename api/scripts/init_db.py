import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from database import Base, engine
from models import Submission, Problem, User

Base.metadata.create_all(bind=engine)
print("Database created successfully")