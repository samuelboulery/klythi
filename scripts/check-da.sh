#!/bin/sh
# Art direction rules a grep can check (docs/interface.md):
#  1. no hexadecimal color nor rgb()/rgba() anywhere in src/ but src/styles/tokens.css;
#  2. no raw Tailwind color class (red-500, bg-white, text-black...) in the new
#     code: src/ui, src/app, src/ecrans, src/fenetres. Colors are named tokens.
# Exit code 1 with every offending line.
cd "$(dirname "$0")/.." || exit 1
status=0

hex=$(grep -rnE '#[0-9a-fA-F]{3,8}\b|rgba?\(' src \
  --include='*.ts' --include='*.tsx' --include='*.css' --include='*.html' \
  | grep -v '^src/styles/tokens.css:' \
  | grep -v '^src/bindings.ts:' \
  | grep -vE 'issue #[0-9]+')
if [ -n "$hex" ]; then
  echo "check:da: hard-coded colors outside src/styles/tokens.css:"
  echo "$hex"
  status=1
fi

palette='red|rose|pink|fuchsia|purple|violet|indigo|blue|sky|cyan|teal|emerald|green|lime|yellow|amber|orange|stone|neutral|zinc|gray|slate|white|black'
utilities='bg|text|border|border-[trblxy]|fill|stroke|ring|ring-offset|outline|from|via|to|shadow|accent|caret|decoration|divide|placeholder'
raw=$(grep -rnoE "(^|[^a-z-])(${utilities})-(${palette})(-[0-9]{2,3})?(/[0-9]+)?\b" \
  src/ui src/app src/ecrans src/fenetres 2>/dev/null)
if [ -n "$raw" ]; then
  echo "check:da: raw Tailwind colors in new code (use a token from tokens.css):"
  echo "$raw"
  status=1
fi

# 3. the small windows' text roles (12 and 11px) stay in src/fenetres: the
#    main window writes 13px or more, and 11px only for capital captions.
petit=$(grep -rnoE "(^|[^-a-z])text-(second|mention)\b" src/ui src/app src/ecrans 2>/dev/null)
if [ -n "$petit" ]; then
  echo "check:da: text-second or text-mention outside src/fenetres (use text-corps):"
  echo "$petit"
  status=1
fi

# 4. the inks merged by the UI audit (N2) do not come back.
encres=$(grep -rnE "encre-(carte|faible)" src 2>/dev/null)
if [ -n "$encres" ]; then
  echo "check:da: encre-carte and encre-faible are gone (encre-titre, encre-second):"
  echo "$encres"
  status=1
fi

[ $status -eq 0 ] && echo "check:da ok"
exit $status
