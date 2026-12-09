const { createWorker } = require("tesseract.js");

async function testOCR() {
    const worker = await createWorker("eng");

    const result = await worker.recognize(
        "D:\\Intern\\AIEdito\\backend\\test-image.jpg"
    );

    console.log("OCR RESULT:");
    console.log(result.data.text);

    await worker.terminate();
}

testOCR();