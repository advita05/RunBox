from pydantic import BaseModel, EmailStr

class SubmissionRequest(BaseModel):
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

class HintRequest(BaseModel):
    language: str
    code: str
    verdict: str | None = None
    error_message: str | None = None
    previous_hints: list[str] = []