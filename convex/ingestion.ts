import { action } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";
import { requireAuthenticatedIdentity } from "./authHelpers";

export const processImage = action({
  args: {
    storage_id: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedIdentity(ctx);
    // 1. Get the file URL
    const fileUrl = await ctx.storage.getUrl(args.storage_id);
    if (!fileUrl) {
      throw new Error("File not found");
    }

    // 2. Fetch the file as base64 (if we are sending it to a vision API)
    // For privacy-respecting setups, we assume a local Ollama or LM Studio instance.
    // LLaVA or a similar vision model must be running locally.
    
    // In a real production setup with Ollama, you'd fetch the image buffer:
    // const response = await fetch(fileUrl);
    // const arrayBuffer = await response.arrayBuffer();
    // const base64Image = Buffer.from(arrayBuffer).toString('base64');
    
    // 3. Call local Vision API (e.g., http://localhost:11434/api/generate)
    // Note: Convex actions run in the cloud. They cannot hit "localhost" on your dev machine
    // unless you expose it via ngrok or similar. 
    // If you run Convex self-hosted, localhost works. 
    // Since we are scaffolding, we will return simulated data, but here is the exact code you'd use:
    
    /*
    const apiResponse = await fetch("https://your-ngrok-url.app/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llava", // or any local vision model
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Extract the following fields from this job description image as JSON: title, organization_name, type (internship/job), application_deadline (ISO date), and jd_text." },
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
            ]
          }
        ]
      })
    });
    const data = await apiResponse.json();
    const extracted = JSON.parse(data.choices[0].message.content);
    */

    // --- MOCK RESPONSE FOR SCAFFOLDING ---
    // Simulating a 2-second processing delay
    await new Promise((resolve) => setTimeout(resolve, 2000));
    
    const extracted = {
      title: "Extracted Job Title (from Image)",
      organization_name: "Extracted Organization",
      type: "internship" as const,
      source: "manual_other" as const,
      application_deadline: Date.now() + 14 * 24 * 60 * 60 * 1000, // +14 days
      jd_text: "This is the extracted text from the image...",
    };

    // 4. Create the Organization if it doesn't exist (we will let the UI handle this, or do it here)
    // Actually, creating DB records from an action requires calling a mutation.
    // Let's create an internal mutation to handle the final DB insert, or return the extracted data to the client so the user can review it before saving.
    // Returning to client is better for the "Drafts" flow!
    
    return extracted;
  },
});
