"""Terminal and package regression for diagrams previously missing branches."""
import json,sys
from pathlib import Path
root=Path(sys.argv[1])
data={int(r["file"][4:7]):r for r in json.loads((root/"results.json").read_text("utf8"))}
for n in (515,530):
    row=data[n]
    assert not row.get("error")
    board=json.loads((root/(row["file"]+".p1.tgarden")).read_text("utf8"))
    pads={p["id"]:p["adapter18"]["pads"] for p in board["parts"] if "adapter18" in p}
    parts={p["ref"]:p for p in row["parts"]}
    nets={k:p["nets"] for k,p in parts.items()}
    if n==515:
        assert len(parts)==10 and pads["U"]==[5,4,12,3,2]
        assert parts["U"]["model"]=="TLV1704-SEP"
        plus,minus,gnd,vs,out=nets["U"]
        load=nets["R6"][1]
        pu=nets["VPU"][0]
        assert len({plus,minus,gnd,vs,out,load,pu})==7
        assert nets["VS"]==[vs,gnd] and nets["VPU"]==[pu,gnd]
        assert nets["R6"]==[vs,load] and nets["I_LOAD"]==[load,gnd]
        assert nets["R4"]==[vs,minus] and nets["R5"]==[minus,gnd]
        assert nets["R1"]==[load,plus] and nets["R2"]==[plus,out] and nets["R3"]==[pu,out]
        val={"VS":10,"VPU":3.3,"R6":.1,"R4":20500,"R5":1e6,"R1":30100,"R2":2e6,"R3":1000}
    else:
        assert len(parts)==11 and pads["U2"]==[1,2,3] and pads["U1"]==[3,2,4,8,1]
        assert parts["U2"]["model"]=="TLV431"
        plus,minus,vee,gnd,base=nets["U1"]
        out=nets["C3"][0]
        esr=nets["C2"][0]
        assert len({plus,minus,vee,gnd,base,out,esr})==7
        assert nets["U2"]==[gnd,gnd,minus] and nets["R4"]==[vee,minus]
        assert nets["T1"]==[vee,base,out] and nets["Vee"]==[vee,gnd]
        assert nets["R1"]==nets["C1"]==[plus,out] and nets["R2"]==[gnd,plus]
        assert nets["Resr"]==[out,esr] and nets["C2"]==[esr,gnd] and nets["C3"]==[out,gnd]
        val={"Vee":-4.5,"R1":1020,"R2":715,"Resr":1,"R4":10000,"C1":24e-9,"C2":47e-6,"C3":1e-6}
    assert gnd=="GND"
    for k,x in val.items():
        assert float(parts[k]["value"])==x,k
    print(n,"terminal and adapter regression passed")
