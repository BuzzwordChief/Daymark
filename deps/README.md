# Bundled dependencies

Daymark ships the following files for offline use. The [asset manifest](../app/assets.py) lists the files served from source and included in the zipapp.

| Dependency | Runtime files | License |
| --- | --- | --- |
| [Inter](https://rsms.me/inter/) | Variable Latin font in WOFF2 format | [SIL OFL](inter/Inter-LICENSE.txt) |
| [Trix](https://github.com/basecamp/trix) 2.1.21 | `dist/trix.umd.min.js` as `trix.js` and `dist/trix.css` | [MIT](trix/Trix-LICENSE.txt) |
| [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 | Minified renderer and worker, plus character maps, standard fonts and image decoders in `pdf-assets.json` | [Apache 2.0 and resource licenses](pdfjs/PDFjs-LICENSE.txt) |
