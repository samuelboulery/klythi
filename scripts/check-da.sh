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

# 5. motion is named (tokens.css, Mouvement): no hand-set duration, curve,
#    delay or animation in a class, and a transition always says which
#    mouvement-* carries it (on the same line). No @keyframes, transition or
#    animation outside tokens.css.
dur=$(grep -rnoE "(^|[^-a-z])(duration|ease|delay)-(\[[^] ]*\]|[0-9]+|linear|in|out|in-out)\b|animate-\[[^] ]*\]|(transition|animation)(Duration|TimingFunction|Delay)?: *[\"'0-9]" \
  src/ui src/app src/ecrans src/fenetres src/overlay src/components 2>/dev/null)
nue=$(grep -rnE "(^|[^-a-z])transition(-[a-z]+|-\[[^] ]*\])?([^-a-z[]|$)" \
  src/ui src/app src/ecrans src/fenetres src/overlay src/components \
  --include='*.tsx' --include='*.ts' 2>/dev/null \
  | grep -vE "mouvement-(vif|doux|ample|jauge|lineaire)" \
  | grep -vE "^[^:]+:[0-9]+: *(//|\*|/\*)")
css=$(grep -rnE "@keyframes|transition|animation|cubic-bezier" src --include='*.css' \
  | grep -v '^src/styles/tokens.css:' | grep -vE "^[^:]+:[0-9]+: *(/\*|\*)")
if [ -n "$dur$nue$css" ]; then
  echo "check:da: hand-set motion (use a mouvement-* utility or an animate-* token):"
  [ -n "$dur" ] && echo "$dur"
  [ -n "$nue" ] && echo "$nue"
  [ -n "$css" ] && echo "$css"
  status=1
fi

# 6. a text role carries its line height: no leading-[...] nor a size in
#    brackets (text-[13px], text-[0.9em]) in the app's code.
interligne=$(grep -rnoE "(^|[^-a-z])(leading-\[[^] ]*\]|text-\[[0-9.]+(px|em|rem)\])" \
  src/ui src/app src/ecrans src/fenetres src/overlay src/components 2>/dev/null)
if [ -n "$interligne" ]; then
  echo "check:da: hand-set line height or size (use a text role from tokens.css):"
  echo "$interligne"
  status=1
fi

# 7. depth and dimming are named too: z-titre, opacity-desactive... `opacity-0`
#    and `opacity-100` show or hide, they do not dim.
magiques=$(grep -rnoE "(^|[^-a-z])(z-(\[[^] ]*\]|[0-9]+)|opacity-(\[[^] ]*\]|[0-9]+))" \
  src/ui src/app src/ecrans src/fenetres src/overlay src/components 2>/dev/null \
  | grep -vE "opacity-(0|100)$")
if [ -n "$magiques" ]; then
  echo "check:da: hand-set depth or opacity (use a z-* or opacity-* token):"
  echo "$magiques"
  status=1
fi

# 8. every token of tokens.css's @theme is named in docs/interface.md, in
#    backticks as a screen writes it (DS-07): a new one comes with its role.
manquants=$(awk '/^@theme/{f=1} f&&/^}/{f=0} f' src/styles/tokens.css \
  | grep -oE "^ *--(color|spacing|radius|text|ease|animate|shadow|z-index)-[a-z0-9-]+:" \
  | grep -vE -- "--text-[a-z-]+--|--color-voix-[2-5]:" | tr -d ' :' \
  | sed -E 's/^--color-//; s/^--spacing-//; s/^--radius-/rounded-/; s/^--z-index-/z-/; s/^--(text|ease|animate|shadow)-/\1-/' \
  | while read -r jeton; do
      grep -qF "\`$jeton\`" docs/interface.md || echo "$jeton"
    done)
if [ -n "$manquants" ]; then
  echo "check:da: tokens missing from docs/interface.md (name them with their role):"
  echo "$manquants"
  status=1
fi

[ $status -eq 0 ] && echo "check:da ok"
exit $status
