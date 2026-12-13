// components/SitesTab.tsx
"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  Globe,
  Plus,
  ExternalLink,
  Loader2,
  Trash2,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ActiveBadge } from "@/components/ui/active-badge";
import type { siteData, unviewedType } from "@/lib/types";
import React from "react";
import { useMutateSites } from "@/app/(main)/reactquery";
import { useErrContext } from "@/app/(main)/ErrContext";
import { cronToText } from "@/lib/dateformatter";

interface SitesTabProps {
  sitesData: siteData[] | undefined;
  selectedSite: siteData | undefined;
  sitesLoading: boolean;
  allSitesUnvieweds: unviewedType[];
  selectedSiteUnviewed: unviewedType | undefined;
  onAddNew: () => void;
  onSelectSite: (site: siteData) => void;
}

function SitesTab({
  sitesData,
  selectedSite,
  allSitesUnvieweds,
  sitesLoading,
  selectedSiteUnviewed,
  onAddNew,
  onSelectSite,
}: SitesTabProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { deleteSite, deletingSite } = useMutateSites();
  const { setErrBody } = useErrContext();

  function confirmDeleteSite(site: siteData) {
    setIsOpen(false);
    setErrBody({
      msg: `Delete ${site.site}, including its screenshots and schedule? This cannot be undone.`,
      label: "Confirm site deletion",
      fnName: "Delete site",
      fn: async () => {
        setErrBody({});
        try {
          await deleteSite(site);
        } catch (error) {
          setErrBody({
            msg: error instanceof Error ? error.message : String(error),
            label: "Delete Site Error!",
          });
        }
      },
    });
  }

  useEffect(() => {
    console.log("In SitesTab, useEffect() ran!", { selectedSite });
  }, []);

  function getScheduleText(cron: string) {
    const text = cronToText(cron);
    return typeof text == "string" ? text : text.error;
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="border-border/50 bg-card/50 hover:bg-card hover:text-text1 text-text1 glass-subtle min-w-[180px] justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <Globe className="text-primary h-4 w-4" />
            <span className="max-w-30 truncate">
              {selectedSite ? (
                <>
                  {selectedSite.site}
                  <ActiveBadge active={selectedSite.active} />
                </>
              ) : sitesLoading ? (
                <Loader2 className="text-primary h-6 w-6 animate-spin" />
              ) : (
                <p className="text-primary hover:text-primary-foreground">
                  Select a site
                </p>
              )}
            </span>
            {selectedSiteUnviewed?.unvieweds?.length && (
              <Badge
                variant="default"
                className="bg-primary h-5 min-w-5 justify-center px-1.5 text-[10px]"
              >
                {selectedSiteUnviewed?.unvieweds?.length}
              </Badge>
            )}
          </div>
          <ChevronDown
            className={`text-muted-foreground h-4 w-4 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        className="border-border/50 text-text1 bg-card/95 glass-elevated w-55"
      >
        <AnimatePresence>
          {sitesData?.map((site, index) => {
            const thisSite = allSitesUnvieweds?.find(
              (u) => u?.site == site.site,
            );

            console.log("In SitesTab", { thisSite, site });

            const scheduleText = getScheduleText(site.cron);
            const isSelected = site.site == selectedSite?.site;

            return (
              <motion.div
                key={site.site}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="flex items-center gap-1"
              >
                <DropdownMenuItem
                  className={`flex flex-1 cursor-pointer items-center justify-between gap-2 ${
                    isSelected ? "bg-primary/10" : ""
                  }`}
                  onClick={() => {
                    !isSelected && onSelectSite(site);
                    setIsOpen(false);
                  }}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <Globe className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                      <span className="max-w-30 truncate text-sm font-medium">
                        {/* replace _ with . */}
                        {site.site}
                      </span>
                      <ActiveBadge active={site.active} className="shrink-0" />
                    </div>
                    <div className="text-muted-foreground flex items-center gap-2 text-[11px]">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span className="max-w-[200px] truncate">
                        {scheduleText}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {(thisSite?.unvieweds?.length || 0) > 0 && (
                      <Badge
                        variant="secondary"
                        className="h-5 min-w-5 justify-center px-1.5 text-[10px]"
                      >
                        {thisSite?.unvieweds.length}
                      </Badge>
                    )}
                    <a
                      href={`https://${site.site?.replaceAll("_", ".")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-muted-foreground hover:text-primary cursor-pointer"
                      aria-label={`Open ${site.site} in new tab`}
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                </DropdownMenuItem>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive h-8 w-8 shrink-0"
                  disabled={deletingSite}
                  aria-label={`Delete ${site.site}`}
                  onClick={() => confirmDeleteSite(site)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {!sitesData?.length && (
          <div className="text-muted-foreground px-2 py-4 text-center text-sm">
            No active sites
          </div>
        )}

        <DropdownMenuSeparator className="bg-border/50" />

        <DropdownMenuItem
          className="text-primary flex cursor-pointer items-center gap-2"
          onClick={() => {
            onAddNew?.();
            setIsOpen(false);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Add new site</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default React.memo(SitesTab);
