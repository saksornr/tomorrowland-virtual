// Offline builds expose local stage programs only.
export const videoChoices=new Map();
export const catalogue=()=>({get:()=>null,choices:()=>[]});
