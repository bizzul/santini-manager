"use client";

import React from "react";
import DialogCreate from "./dialogCreate";
import { VoiceInputButton } from "@/components/voice-input";
import { SHOW_AI_ASSISTANTS } from "@/lib/feature-visibility";
import { Data } from "./page";

interface ProjectsHeaderProps {
    data: Data;
    domain: string;
    siteId: string;
}

export function ProjectsHeader({ data, domain, siteId }: ProjectsHeaderProps) {
    return (
        <div className="flex items-center gap-2">
            {SHOW_AI_ASSISTANTS ? <VoiceInputButton domain={domain} siteId={siteId} /> : null}
            <DialogCreate data={data} />
        </div>
    );
}
