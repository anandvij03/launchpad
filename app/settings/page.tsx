"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { X, Plus, Save } from "lucide-react";

export default function SettingsPage() {
  const settings = useQuery(api.ai.getUserSettings);
  const saveSettings = useMutation(api.ai.saveUserSettings);

  const [keywords, setKeywords] = useState<string[]>([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [interests, setInterests] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);

  // Load existing settings once available
  if (settings !== undefined && !isLoaded) {
    setKeywords(settings?.profile_keywords || []);
    setInterests(settings?.research_interests || "");
    setIsLoaded(true);
  }

  const handleAddKeyword = () => {
    if (newKeyword.trim() && !keywords.includes(newKeyword.trim())) {
      setKeywords([...keywords, newKeyword.trim()]);
      setNewKeyword("");
    }
  };

  const handleRemoveKeyword = (kw: string) => {
    setKeywords(keywords.filter(k => k !== kw));
  };

  const handleSave = async () => {
    await saveSettings({
      profile_keywords: keywords,
      research_interests: interests,
    });
    alert("Settings saved successfully!");
  };

  if (settings === undefined) return <div className="p-8">Loading settings...</div>;

  return (
    <div className="flex-1 overflow-y-auto bg-background p-8">
      <div className="max-w-2xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">User Profile & Settings</h1>
          <p className="text-muted-foreground">
            Configure your keywords and interests. These are used by the AI Fit Scoring engine to evaluate opportunities and advisors.
          </p>
        </div>

        <div className="space-y-4">
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h2 className="text-xl font-semibold mb-4">Profile Keywords</h2>
            <div className="flex gap-2 mb-4">
              <Input 
                placeholder="e.g. React, TypeScript, Product Management, CFD..."
                value={newKeyword}
                onChange={e => setNewKeyword(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAddKeyword()}
              />
              <Button onClick={handleAddKeyword} variant="secondary">
                <Plus className="h-4 w-4 mr-2" /> Add
              </Button>
            </div>
            
            <div className="flex flex-wrap gap-2">
              {keywords.map(kw => (
                <div key={kw} className="flex items-center gap-1 bg-primary/10 text-primary px-3 py-1.5 rounded-full text-sm font-medium">
                  {kw}
                  <button onClick={() => handleRemoveKeyword(kw)} className="hover:bg-primary/20 rounded-full p-0.5 ml-1">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {keywords.length === 0 && (
                <span className="text-sm text-muted-foreground italic">No keywords added yet.</span>
              )}
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h2 className="text-xl font-semibold mb-4">Research & Career Interests</h2>
            <Textarea 
              placeholder="Describe your long-term goals, specific research fields, or the exact type of role you are looking for..."
              className="min-h-[150px]"
              value={interests}
              onChange={e => setInterests(e.target.value)}
            />
          </div>

          <div className="flex justify-end pt-4">
            <Button size="lg" onClick={handleSave}>
              <Save className="h-4 w-4 mr-2" />
              Save Profile
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
