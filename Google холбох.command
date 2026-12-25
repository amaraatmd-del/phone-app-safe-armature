#!/bin/zsh -l
# Google-ийн түлхүүрийг supabase/.env-д (git-д орохгүй) хадгалаад Supabase руу илгээнэ.
cd "${0:A:h}" || exit 1
stop() { echo "\n$1"; read -k 1; exit 1; }
echo "Google холбох\n"
read -r "id?1. Client ID-г тавиад (Cmd+V) Enter дарна: "
id=${id//[[:space:]]/}
[[ $id =~ '^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$' ]] || stop "Client ID буруу байна. Төгсгөл нь .apps.googleusercontent.com байх ёстой. Дахин оролдоно уу."
read -rs "secret?2. Client secret-ийг тавиад Enter дарна (дэлгэцэнд харагдахгүй): "
secret=${secret//[[:space:]]/}
[[ $secret =~ '^[A-Za-z0-9_-]{20,}$' ]] || stop "Client secret буруу байна. Дахин хуулж оролдоно уу."
umask 077
{ grep -v '^GOOGLE_CLIENT_' supabase/.env; echo "GOOGLE_CLIENT_ID=$id"; echo "GOOGLE_CLIENT_SECRET=$secret"; } > supabase/.env.new && mv supabase/.env.new supabase/.env
echo "\n\n3. Өөрчлөлтийн жагсаалт гарна. Асуухад y гэж бичээд Enter дарна.\n"
npx --yes supabase@3.8.0 config push --remote --agent no || stop "Илгээж чадсангүй. Дээрх бичгийг Claude-д харуулна уу."
echo "\nДУУСЛАА. Claude руу буцаад \"болсон\" гэж бичнэ үү."
read -k 1
