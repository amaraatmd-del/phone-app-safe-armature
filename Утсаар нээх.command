#!/bin/zsh -l
# Expo Go-оор, өөр сүлжээнээс (утасны дата) нээнэ. Зогсоох: энэ цонхыг хаана.
cd "${0:A:h}" || exit 1
stop() { echo "$1"; read -k 1; exit 1; }
command -v npm >/dev/null || stop "Node.js олдсонгүй. https://nodejs.org сайтаас суулгана уу."
[ -d node_modules ] || npm install || stop "Суулгаж чадсангүй. Интернэтээ шалгана уу."
if npx expo whoami 2>&1 | grep -qi "not logged in"; then
  echo "Expo бүртгэлээрээ нэвтэрнэ үү (бүртгэлгүй бол эхлээд https://expo.dev/signup)."
  npx expo login || stop "Нэвтэрч чадсангүй. Цонхоо хаагаад дахин оролдоно уу."
fi
echo "QR код гарахыг хүлээгээд утсаараа уншуулна уу."
npx expo start --go --tunnel --port 8090
stop "Зогслоо. Дээрх алдааны бичгийг хуулж илгээнэ үү."
