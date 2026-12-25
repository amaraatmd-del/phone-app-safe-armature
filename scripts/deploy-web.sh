#!/bin/zsh
# Интернэт хувилбарыг GitHub-аар дамжуулалгүй шууд шинэчилнэ: npm run deploy
set -e
cd "${0:A:h}/.."
npx --yes vercel@69.8.0 deploy --prod --yes --scope amka5
