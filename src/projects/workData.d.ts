// Types for the /work data the club reads (src/redesign/workData.js).
declare module '*/redesign/workData.js' {
  export interface SelectedProject {
    id: string;
    year: string;
    name: string;
    industry: string;
    summary: string;
    link: string;
    logo: string;
    body: string;
    technologies: string[];
  }
  export interface ArchiveProject {
    name: string;
    scope: string;
    type: string | null;
    link: string | null;
  }
  export const SELECTED_PROJECTS: SelectedProject[];
  export const WORK_ARCHIVE: ArchiveProject[];
}
