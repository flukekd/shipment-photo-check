Label reading uses these files. The programs are under the Apache License 2.0 (see LICENSE.txt); the language data package is published under the MIT License:

- `tesseract.min.js` and `worker.min.js`: tesseract.js 5.1.1. One change in `worker.min.js`: where language names are joined, `t.data` became `t.code`, so that language data can be passed in directly.
- `tesseract-core*.wasm.js`: tesseract.js-core 5.1.1.
- `eng.txt`: English language data from `@tesseract.js-data/eng` 1.0.0 (4.0.0_best_int), gzip then base64.
