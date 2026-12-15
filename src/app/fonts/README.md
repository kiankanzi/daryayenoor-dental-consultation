# Vazirmatn, trimmed

`vazirmatn-subset.woff2` is [Vazirmatn](https://github.com/rastikerdar/vazirmatn) v33 (SIL Open Font
License, see `OFL.txt`), made smaller for the web:

- the weight axis is limited to 400–800, the weights the app uses;
- only the characters Persian and English text need are kept.

It went from 111 KB to 49 KB. To make it again from the variable font (fontTools: `pip install fonttools brotli`):

```bash
fonttools varLib.instancer 'Vazirmatn[wght].woff2' wght=400:800 -o vazir-400-800.ttf
pyftsubset vazir-400-800.ttf --layout-features='*' --flavor=woff2 --output-file=vazirmatn-subset.woff2 \
  --unicodes="U+0020-007E,U+00A0-00FF,U+060C,U+061B,U+061F,U+0621-063A,U+0640-0656,U+0660-066D,U+0670,U+067E,U+0686,U+0698,U+06A9,U+06AF,U+06C0,U+06CC,U+06D4,U+06F0-06F9,U+200C-200F,U+2010-2027,U+2030-203A,U+2066-2069,U+2190-2193,U+2212"
```

A character outside this set (Arabic letters used only in Urdu, for example) is drawn in the
device's own font.
