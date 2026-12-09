require("dotenv").config();

const fs = require("fs");
const prisma = require("./lib/prisma");

async function main() {
    try {
        const document = await prisma.document.findFirst({
            where: {
                fileName: "test-image.jpg",
            },
            orderBy: {
                id: "desc",
            },
        });

        if (!document) {
            console.log("DOCUMENT NOT FOUND");
            return;
        }

        fs.writeFileSync(
            "./python/ocr_test.json",
            document.extractedText || "",
            "utf8"
        );

        console.log("OCR JSON CREATED:");
        console.log(
            "D:\\Intern\\AIEdito\\backend\\python\\ocr_test.json"
        );

        console.log("ORIGINAL FILE:");
        console.log(document.originalFile);
    } catch (error) {
        console.error("ERROR:", error);
    } finally {
        await prisma.$disconnect();
    }
}

main();