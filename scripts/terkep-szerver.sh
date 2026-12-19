#!/bin/bash
# SAJÁT TÉRKÉPSZERVER (v0.1.223)
# Egy saját Overpass szerver ugyanezen a gépen, csak Magyarország térképével.
# - Docker konténerben fut (wiktorn/overpass-api), csak a gépen belülről érhető el (127.0.0.1:12345).
# - Az első betöltés 1–3 óra (letöltés + feldolgozás + területek). Utána naponta magától frissül az OSM-ből (Geofabrik).
# - A játék 10 percenként megnézi, kész-e és friss-e; ha igen, ezt használja elsőnek, különben a nyilvánosakat.
#   Semmit nem kell átállítani, újraindítani sem.
#
# Használat (rootként a szerveren):
#   bash /opt/survival-go/scripts/terkep-szerver.sh            telepítés + indítás (egyszer kell)
#   bash /opt/survival-go/scripts/terkep-szerver.sh allapot    hol tart, működik-e
#   bash /opt/survival-go/scripts/terkep-szerver.sh leallit    leállítja (a játék a nyilvánosra vált vissza)
#   bash /opt/survival-go/scripts/terkep-szerver.sh torol      leállítja és törli az adatbázist is (újrakezdéshez)

NAME=overpass
DB=/opt/overpass_db
PORT=12345
IMAGE=wiktorn/overpass-api:latest
URL="http://127.0.0.1:$PORT/api/interpreter"

teszt() {
    # Budapest közepe: mely területeken áll (ehhez a területek is kellenek, a játék is így kérdez)
    local r
    r=$(curl -s -m 20 --data-urlencode 'data=[out:json][timeout:15];is_in(47.4979,19.0402);out ids;' "$URL" 2>/dev/null)
    local n ts
    n=$(echo "$r" | grep -o '"type": *"area"' | wc -l)
    ts=$(echo "$r" | grep -o '"timestamp_osm_base": *"[^"]*"' | head -1 | sed 's/.*: *"//;s/"//')
    if [ -n "$ts" ] && [ "$n" -gt 0 ]; then
        echo "KÉSZ: működik. Térkép állapota: $ts (UTC). A játék 10 percen belül magától átáll rá."
        return 0
    elif [ -n "$ts" ]; then
        echo "FÉLKÉSZ: az épületek már megvannak ($ts), a területek (telepek, városrészek) még készülnek. Várj még."
        return 1
    else
        echo "MÉG TÖLT: a szerver még nem válaszol. Ez az első 1–3 órában normális."
        return 1
    fi
}

case "$1" in
allapot)
    echo "== Konténer =="
    docker ps -a --filter name=^/$NAME$ --format '{{.Status}}' 2>/dev/null || echo "nincs Docker"
    echo "== Hely az adatbázisnak =="
    du -sh $DB 2>/dev/null; df -h / | tail -1
    echo "== Utolsó naplósorok =="
    docker logs --tail 8 $NAME 2>&1 | cut -c1-160
    echo "== Próba =="
    teszt
    exit 0 ;;
leallit)
    docker stop $NAME && echo "Leállítva. A játék magától a nyilvános szerverekre vált."
    exit 0 ;;
torol)
    docker rm -f $NAME 2>/dev/null; rm -rf $DB
    echo "Törölve. Újratelepítés: bash $0"
    exit 0 ;;
esac

# ---- TELEPÍTÉS ----
set -e
echo "1/4 Szabad hely ellenőrzése…"
FREE=$(df -BG --output=avail / | tail -1 | tr -dc '0-9')
if [ "$FREE" -lt 25 ]; then echo "Kevés a hely: ${FREE} GB szabad, legalább 25 GB kell. Leálltam."; exit 1; fi
echo "   ${FREE} GB szabad, elég."

echo "2/4 Docker…"
if ! command -v docker >/dev/null 2>&1; then
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io
fi
systemctl enable --now docker >/dev/null 2>&1 || true
docker --version

if docker ps -a --format '{{.Names}}' | grep -qx $NAME; then
    echo "A térképszerver már telepítve van. Állapot: bash $0 allapot"
    exit 0
fi

echo "3/4 Térképszerver letöltése…"
docker pull -q $IMAGE
mkdir -p $DB

echo "4/4 Indítás (innentől magától tölt, ezt az ablakot bezárhatod)…"
docker run -d --name $NAME --restart unless-stopped \
    --memory 4g --log-opt max-size=20m --log-opt max-file=3 \
    -e OVERPASS_META=no \
    -e OVERPASS_MODE=init \
    -e OVERPASS_PLANET_URL=https://download.geofabrik.de/europe/hungary-latest.osm.pbf \
    -e OVERPASS_PLANET_PREPROCESS='mv /db/planet.osm.bz2 /db/planet.osm.pbf && osmium cat -o /db/planet.osm.bz2 /db/planet.osm.pbf && rm /db/planet.osm.pbf' \
    -e OVERPASS_DIFF_URL=https://download.geofabrik.de/europe/hungary-updates/ \
    -e OVERPASS_COMPRESSION=gz \
    -e OVERPASS_FLUSH_SIZE=2 \
    -e OVERPASS_RULES_LOAD=10 \
    -e OVERPASS_UPDATE_SLEEP=3600 \
    -e OVERPASS_STOP_AFTER_INIT=false \
    -e OVERPASS_ALLOW_DUPLICATE_QUERIES=yes \
    -v $DB:/db \
    -p 127.0.0.1:$PORT:80 \
    $IMAGE >/dev/null

echo
echo "Elindult. Az első betöltés 1–3 óra. Közben a játék a nyilvános szerverekről fut tovább."
echo "Hogy hol tart:  bash $0 allapot"
