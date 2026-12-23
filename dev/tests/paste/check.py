# Runs every paste format in corpus.py through the app and compares with expected.json.
import json,subprocess,sys,os
here=os.path.dirname(os.path.abspath(__file__))
subprocess.run([sys.executable,os.path.join(here,'run.py')],stdout=subprocess.DEVNULL,check=True)
got=json.load(open('/tmp/paste_out.json'));exp=json.load(open(os.path.join(here,'expected.json')))
bad=[k for k in exp if got.get(k)!=exp[k]]
print('paste formats:',len(exp),'changed:',bad or 'none');sys.exit(1 if bad else 0)
