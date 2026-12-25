#!/bin/zsh -l
# Хоёр дарахад аппыг ажиллуулж, браузерт нээнэ. Зогсоох: энэ цонхыг хаана.
cd "${0:A:h}" || exit 1
if ! command -v npm >/dev/null; then
  echo "Node.js олдсонгүй. https://nodejs.org сайтаас суулгаад дахин оролдоно уу."; read -k 1; exit 1
fi
[ -d node_modules ] || npm install || { echo "Суулгаж чадсангүй. Интернэтээ шалгана уу."; read -k 1; exit 1; }
npx expo start --web
echo "Апп зогслоо. Дээрх алдааны бичгийг хуулж илгээнэ үү."; read -k 1
