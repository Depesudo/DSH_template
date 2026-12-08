// Explicit, reviewed versions only. Do not infer prerelease compatibility.
export const harnessVersions=Object.freeze(["0.2.2-rc.3","0.2.2-rc.5","0.2.3-alpha.3"]);
export const harnessRange=harnessVersions.join(' || ');
export const desktopTargets=Object.freeze([
  Object.freeze({product:'DeepSeek Harness',harness:['0.2.2-rc.3','0.2.2-rc.5'],install:['native','harness-cli']}),
  Object.freeze({product:'DSH Desktop',publisher:'DataElement',version:'0.15.0',harness:['0.2.3-alpha.3'],install:['native']})
]);
export function isSupportedHarness(version){return typeof version==='string'&&harnessVersions.includes(version);}
export function assertCompatibility(manifest){
  if(manifest.dsh!==harnessRange||JSON.stringify(manifest.harnessVersions)!==JSON.stringify(harnessVersions)||JSON.stringify(manifest.desktopTargets)!==JSON.stringify(desktopTargets))throw Error('Offline kit compatibility matrix mismatch; use the matching complete kit.');
}
