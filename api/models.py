from sqlalchemy import Column, Integer, String, DateTime, Text
from datetime import datetime
from database import Base

class Submission(Base):
    __tablename__ = "submissions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer)
    problem_name = Column(String)
    language = Column(String)
    code = Column(String)
    verdict = Column(String, default="pending")
    passed = Column(Integer, nullable=True)
    total = Column(Integer, nullable=True)
    message = Column(Text, nullable=True)
    runtime_ms = Column(Integer, nullable=True)
    test_results = Column(Text, nullable=True)  # JSON list of per-test results
    created_at = Column(DateTime, default=datetime.utcnow)

class Problem(Base):
    __tablename__ = "problems"

    id = Column(String, primary_key=True)
    title = Column(String)
    difficulty = Column(String)
    statement = Column(Text)
    sample_input = Column(Text)
    sample_output = Column(Text)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    username = Column(String, unique=True, nullable=False)
    country = Column(String, nullable=False)      
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)