const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

// EasyOCR Python environment
const pythonExecutable = path.join(
    __dirname,
    "../.ocr-env/Scripts/python.exe"
);

// Python scripts
const easyOcrScript = path.join(
    __dirname,
    "../python/easyocr_detect.py"
);

const cleanOcrScript = path.join(
    __dirname,
    "../python/clean_ocr.py"
);

// Temporary OCR files
const runtimeDirectory = path.join(
    __dirname,
    "../python/runtime_ocr"
);

async function runPython(scriptPath, argumentsList) {
    const modelDir = path.join(__dirname, "../.easyocr-models");
    const result = await execFileAsync(
        pythonExecutable,
        [scriptPath, ...argumentsList],
        {
            windowsHide: true,
            timeout: 300000,
            maxBuffer: 20 * 1024 * 1024,
            env: {
                ...process.env,
                EASYOCR_MODULE_PATH: modelDir
            }
        }
    );

    if (result.stdout) {
        console.log(result.stdout);
    }

    if (result.stderr) {
        console.log(result.stderr);
    }

    return result;
}

async function runEasyOCR(imagePath) {
    try {
        fs.mkdirSync(runtimeDirectory, {
            recursive: true
        });

        const uniqueId =
            Date.now() +
            "-" +
            Math.random()
                .toString(36)
                .slice(2, 8);

        const rawJsonPath = path.join(
            runtimeDirectory,
            `${uniqueId}-raw.json`
        );

        const cleanedJsonPath = path.join(
            runtimeDirectory,
            `${uniqueId}-cleaned.json`
        );

        console.log("=================================");
        console.log("STARTING EASYOCR BACKEND PROCESS");
        console.log("IMAGE:", imagePath);
        console.log("=================================");

        // Step 1: Run EasyOCR
        await runPython(
            easyOcrScript,
            [
                imagePath,
                rawJsonPath
            ]
        );

        // Step 2: Clean OCR results
        await runPython(
            cleanOcrScript,
            [
                rawJsonPath,
                cleanedJsonPath
            ]
        );

        // Check output
        if (!fs.existsSync(cleanedJsonPath)) {
            throw new Error(
                "EasyOCR did not create the cleaned JSON file."
            );
        }

        // Read cleaned OCR result
        const cleanedText = fs.readFileSync(
            cleanedJsonPath,
            "utf8"
        );

        const ocrData = JSON.parse(
            cleanedText
        );

        console.log(
            "EASYOCR REGIONS:",
            ocrData.regions?.length || 0
        );

        // Delete temporary files
        try {
            if (fs.existsSync(rawJsonPath)) {
                fs.unlinkSync(rawJsonPath);
            }

            if (fs.existsSync(cleanedJsonPath)) {
                fs.unlinkSync(cleanedJsonPath);
            }
        } catch (cleanupError) {
            console.log(
                "Temporary OCR cleanup warning:",
                cleanupError.message
            );
        }

        return {
            text: ocrData.text || "",
            regions: ocrData.regions || [],
            objects: ocrData.objects || [],
            imageWidth: ocrData.imageWidth || null,
            imageHeight: ocrData.imageHeight || null,
        };

    } catch (error) {
        console.error(
            "EasyOCR backend error:",
            error
        );

        throw new Error(
            "EasyOCR processing failed."
        );
    }
}

module.exports = {
    runEasyOCR
};