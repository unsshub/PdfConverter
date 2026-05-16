import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import multer from "multer";
import { PDFDocument } from "pdf-lib";
import * as pdfParseModule from "pdf-parse";
const pdfParse = (pdfParseModule as any).default || pdfParseModule;
import { Document, Packer, Paragraph, TextRun } from "docx";
import ExcelJS from "exceljs";
import { GoogleGenAI } from "@google/genai";
import fs from "fs/promises";

const upload = multer({ storage: multer.memoryStorage() });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  const genAI = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

  // Split PDF
  app.post("/api/split", upload.single("pdf"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "No PDF provided" });
      const { pages } = req.body; // e.g. "1,2-5,7"
      const pageSelection = JSON.parse(pages);

      const pdfDoc = await PDFDocument.load(req.file.buffer);
      const splitDocs: Buffer[] = [];

      for (const selection of pageSelection) {
        const newPdf = await PDFDocument.create();
        const pagesToCopy = typeof selection === "number" ? [selection - 1] : Array.from({ length: selection.end - selection.start + 1 }, (_, i) => selection.start + i - 1);
        
        const copiedPages = await newPdf.copyPages(pdfDoc, pagesToCopy);
        copiedPages.forEach((page) => newPdf.addPage(page));
        
        const pdfBytes = await newPdf.save();
        splitDocs.push(Buffer.from(pdfBytes));
      }

      // For simplicity in this turn, return the first one or a zip if multiple
      // Realistically we should handle zip, but for now let's return the first split part or single result
      res.setHeader("Content-Type", "application/pdf");
      res.send(splitDocs[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Merge PDFs
  app.post("/api/merge", upload.array("pdfs"), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length < 2) return res.status(400).json({ error: "At least 2 PDFs required" });

      const mergedPdf = await PDFDocument.create();
      for (const file of files) {
        const pdfDoc = await PDFDocument.load(file.buffer);
        const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices());
        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }

      const pdfBytes = await mergedPdf.save();
      res.setHeader("Content-Type", "application/pdf");
      res.send(Buffer.from(pdfBytes));
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Convert to Word
  app.post("/api/convert/word", upload.single("pdf"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "No PDF provided" });
      
      const data = await pdfParse(req.file.buffer);
      const text = data.text;

      const doc = new Document({
        sections: [{
          properties: {},
          children: text.split("\n").map(line => new Paragraph({
            children: [new TextRun(line)],
          })),
        }],
      });

      const buffer = await Packer.toBuffer(doc);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", "attachment; filename=converted.docx");
      res.send(buffer);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Convert to Excel
  app.post("/api/convert/excel", upload.single("pdf"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "No PDF provided" });
      
      const data = await pdfParse(req.file.buffer);
      const lines = data.text.split("\n").filter(l => l.trim().length > 0);

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Converted PDF");

      lines.forEach((line, index) => {
        // Simple heuristic: split by multiple spaces or tabs
        const cells = line.split(/\s{2,}|\t/);
        worksheet.addRow(cells);
      });

      const buffer = await workbook.xlsx.writeBuffer();
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", "attachment; filename=converted.xlsx");
      res.send(buffer);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
