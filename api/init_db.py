from db import Base, engine
from models import Submission, Problem, User

Base.metadata.create_all(bind=engine)
print("Database created successfully")