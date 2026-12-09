FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates curl software-properties-common \
    && rm -rf /var/lib/apt/lists/* \
    && add-apt-repository -y ppa:deadsnakes/ppa \
    && apt-get update \
    && apt-get install -y --no-install-recommends python3.11 \
    && rm -rf /var/lib/apt/lists/* \
    && curl -L -o /usr/local/bin/yt-dlp.real https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    && printf '#!/bin/sh\nexec python3.11 /usr/local/bin/yt-dlp.real "$@"\n' > /usr/local/bin/yt-dlp \
    && chmod a+rx /usr/local/bin/yt-dlp /usr/local/bin/yt-dlp.real \
    && groupadd --system app && useradd --system --gid app --home-dir /app app
WORKDIR /app
COPY target/audio-converter-api-1.0.0.jar app.jar
RUN mkdir -p /data/avatars && chown -R app:app /app /data
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
