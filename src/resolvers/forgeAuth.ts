import { asUser, route } from '@forge/api';

/**
 * Is the person using the app a Jira administrator? Asks Jira as THAT user
 * (`GET /rest/api/3/mypermissions?permissions=ADMINISTER`, scope read:jira-work), so the
 * answer cannot be forged from the browser. Any failure counts as "no".
 */
export async function isJiraAdmin(): Promise<boolean> {
  try {
    const res = await asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return false;
    const data = (await res.json()) as { permissions?: { ADMINISTER?: { havePermission?: boolean } } };
    return data.permissions?.ADMINISTER?.havePermission === true;
  } catch {
    return false;
  }
}
