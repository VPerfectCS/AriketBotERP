# Sums up bench/run/decide-*.json: how often each decision model was right, and how fast.
import glob, json, os, statistics as st
os.chdir(os.path.dirname(os.path.abspath(__file__)))
print(f"{'service':10}{'area':>7}{'action':>8}{'ready':>7}{'WRONG area':>12}{'WRONG ready':>13}{'errors':>8}{'median s':>10}{'p90 s':>7}{'>2.5s':>7}{'tokens/q':>10}")
for f in sorted(glob.glob('run/decide-*.json')):
    d = json.load(open(f)); r = d['rows']; ok = [x for x in r if 'error' not in x]; n = len(r); t = sorted(x['milliseconds'] / 1000 for x in r)
    s = lambda k: sum(x[k] for x in ok)
    print(f"{f[11:-5]:10}{s('rightArea'):>4}/{n}{s('rightAction'):>5}/{n}{s('rightReady'):>4}/{n}{s('wrongArea'):>12}{s('wrongReady'):>13}{n-len(ok):>8}{st.median(t):>10.2f}{t[int(n*.9)]:>7.2f}{sum(x > 2.5 for x in t):>7}{d['tokens']//n:>10}")
