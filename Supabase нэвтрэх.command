#!/bin/zsh -l
# Supabase бүртгэлээр энэ Mac-ийг нэг удаа нэвтрүүлнэ.
cd "${0:A:h}" || exit 1
echo "Браузер нээгдэнэ. Supabase-д бүртгүүлэх эсвэл нэвтэрнэ үү."
echo "Код гарвал энэ цонхонд хуулж тавиад Enter дарна.\n"
if npx --yes supabase@3.8.0 login --agent no; then
  echo "\nБОЛЛОО. Claude руу буцаад \"болсон\" гэж бичнэ үү."
else
  echo "\nНэвтэрч чадсангүй. Цонхоо хаагаад файл дээр дахин хоёр дарна уу."
fi
read -k 1
