const { createWorker } = require("tesseract.js");

async function testOCR() {
    const worker = await createWorker("eng");

    const result = await worker.recognize(
        "https://tesseract.projectnaptha.com/img/eng_bw.png",
        {},
        {
            tsv: true
        }
    );

    const lines = result.data.tsv.trim().split("\n");

    const words = [];

    // Skip TSV header
    for (let i = 1; i < lines.length; i++) {
        const columns = lines[i].split("\t");

        const level = Number(columns[0]);

        // Level 5 = individual word
        if (level !== 5) {
            continue;
        }

        const text = columns[11]?.trim();

        if (!text) {
            continue;
        }

        words.push({
            text: text,
            left: Number(columns[6]),
            top: Number(columns[7]),
            width: Number(columns[8]),
            height: Number(columns[9]),
            confidence: Number(columns[10])
        });
    }

    console.log("OCR WORD DATA:");
    console.dir(words, { depth: null });

    await worker.terminate();
}

testOCR();