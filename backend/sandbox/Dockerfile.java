FROM eclipse-temurin:21-jdk

RUN useradd -m runner
WORKDIR /code
USER runner

CMD ["sh"]
