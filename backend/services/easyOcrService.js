
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

// Python environment paths
const windowsPython = path.join(
    __dirname,
    "../.ocr-env/Scripts/python.exe"
);

const linuxPython = path.join(
    __dirname,
    "../.ocr-env/bin/python"
);

// Select Python executable based on environment
function getPythonExecutable() {
    // Allow Railway or another deployment to specify Python explicitly
    if (process.env.PYTHON_EXECUTABLE) {
        return process.env.PYTHON_EXECUTABLE;
    }

    // Prefer the project's virtual environment
    if (process.platform === "win32") {
        if (fs.existsSync(windowsPython)) {
            return windowsPython;
        }

        return "python";
    }

    if (fs.existsSync(linuxPython)) {
        return linuxPython;
    }

    return "python3";
}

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

// Run a Python script
async function runPython(scriptPath, argumentsList) {
    if (!fs.existsSync(scriptPath)) {
        throw new Error(
            `Python script not found: ${scriptPath}`
        );
    }

    const pythonExecutable = getPythonExecutable();

    const modelDir = path.join(
        __dirname,
        "../.easyocr-models"
    );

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

// Main EasyOCR processing function
async function runEasyOCR(imagePath) {
    let rawJsonPath = null;
    let cleanedJsonPath = null;

    try {
        if (!fs.existsSync(imagePath)) {
            throw new Error(
                `Input image not found: ${imagePath}`
            );
        }

        fs.mkdirSync(runtimeDirectory, {
            recursive: true
        });

        const uniqueId =
            Date.now() +
            "-" +
            process.pid +
            "-" +
            Math.random().toString(36).slice(2, 8);

        rawJsonPath = path.join(
            runtimeDirectory,
            `${uniqueId}-raw.json`
        );

        cleanedJsonPath = path.join(
            runtimeDirectory,
            `${uniqueId}-cleaned.json`
        );

        console.log("=================================");
        console.log("STARTING EASYOCR BACKEND PROCESS");
        console.log("IMAGE:", imagePath);
        console.log("PLATFORM:", process.platform);
        console.log("PYTHON:", getPythonExecutable());
        console.log("=================================");

        // Step 1: Run EasyOCR detection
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

        // Step 3: Check output file
        if (!fs.existsSync(cleanedJsonPath)) {
            throw new Error(
                "EasyOCR did not create the cleaned JSON file."
            );
        }

        // Step 4: Read cleaned OCR result
        const cleanedText = fs.readFileSync(
            cleanedJsonPath,
            "utf8"
        );

        const ocrData = JSON.parse(cleanedText);

        console.log(
            "EASYOCR REGIONS:",
            ocrData.regions?.length || 0
        );

        // Step 5: Return OCR result
        return {
            text: ocrData.text || "",
            regions: ocrData.regions || [],
            objects: ocrData.objects || [],
            imageWidth: ocrData.imageWidth || null,
            imageHeight: ocrData.imageHeight || null
        };

    } catch (error) {
        console.error(
            "EasyOCR backend error:",
            error.message
        );

        throw new Error(
            `EasyOCR processing failed: ${error.message}`
        );

    } finally {
        // Always clean up temporary files
        try {
            if (rawJsonPath && fs.existsSync(rawJsonPath)) {
                fs.unlinkSync(rawJsonPath);
            }

            if (
                cleanedJsonPath &&
                fs.existsSync(cleanedJsonPath)
            ) {
                fs.unlinkSync(cleanedJsonPath);
            }
        } catch (cleanupError) {
            console.warn(
                "Temporary OCR cleanup warning:",
                cleanupError.message
            );
        }
    }
}

module.exports = {
    runEasyOCR
};
