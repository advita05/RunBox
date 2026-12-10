FROM gcc:13-bookworm

RUN useradd -m runner
WORKDIR /code
USER runner

CMD ["sh"]