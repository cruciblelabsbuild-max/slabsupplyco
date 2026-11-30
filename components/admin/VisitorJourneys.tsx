import type {visitorJourneys} from '../../lib/visitor-journeys';
import styles from './AnalyticsDashboard.module.css';
export default function VisitorJourneys({data}:{data:Awaited<ReturnType<typeof visitorJourneys>>|null}){
 if(!data)return <section className={styles.panel}><h2>Ad sources & visitor journeys</h2><p>Visitor reporting could not load. Refresh to retry.</p></section>;
 const f=data.funnel,stages=[['Visits',f.visits],['Card views',f.cards],['Added to bag',f.bags],['Join page',f.joins],['Checkout opened',f.checkouts],['Paid',f.purchases]] as const;
 return <section className={styles.panel}><div className={styles.panelHeading}><div><h2>Ad sources & visitor journeys</h2><p>Follow the path from an ad click to checkout.</p></div></div>
 <dl className={styles.funnel}>{stages.map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count}</dd><small>{f.visits?Math.round(count/f.visits*100):0}% of visits</small></div>)}</dl>
 <p className={styles.footnote}>Stage totals count visits that reached each action; visitors can skip stages. Sources use the first landing in a visit. Individual ads require URL tags. Untagged Facebook clicks are grouped together.</p>
 <div className={styles.tableScroll}><table><thead><tr><th>Source / campaign</th><th>Ad</th><th>Device</th><th>Visits</th><th>Bag adds</th><th>Checkouts</th><th>Paid visits</th></tr></thead><tbody>{data.campaigns.map((r,i)=><tr key={i}><td>{r.source}{r.medium&&` · ${r.medium}`}<br/>{r.campaign||'No campaign tag'}</td><td>{r.ad||'Untagged'}</td><td>{r.device}</td><td>{r.visits}</td><td>{r.bags}</td><td>{r.checkouts}</td><td>{r.purchases}</td></tr>)}</tbody></table></div>
 {!data.campaigns.length&&<p className={styles.empty}>New visits will appear here after tracking is deployed.</p>}
 <div className={styles.journeyColumns}><div><h3>Last page before leaving</h3><p className={styles.footnote}>Visits inactive for 30 minutes, excluding paid visits. This indicates a last observed page, not the exact moment a tab closed.</p><dl className={styles.rows}>{data.exits.map(r=><div key={r.path}><dt>{r.path}</dt><dd>{r.visits}</dd></div>)}</dl>{!data.exits.length&&<p className={styles.empty}>No completed non-purchasing visits yet.</p>}</div>
 <div><h3>Recent journeys</h3>{data.recent.map(r=><details className={styles.journey} key={r.id}><summary><span>{r.source}{r.ad?` · ${r.ad}`:''} · {r.device}</span><strong>{r.purchased?'Paid':r.active?'Active':'Ended'}</strong></summary><p>{r.pages.join(' → ')||r.landing}</p><small>Last observed: {r.lastPath} · {new Date(r.lastSeen).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</small></details>)}</div></div>
 </section>;
}
