from pydantic import BaseModel, EmailStr

class SubmissionRequest(BaseModel):
    user_id: int
    problem_name: str
    language: str
    code: str

class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    username: str
    country: str
    password: str

class LoginRequest(BaseModel):
    username: str
    password: str