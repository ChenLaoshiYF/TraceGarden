"""Independent schematic checks for the two TI current pump simulation pages."""
import json, sys, math
from pathlib import Path

def verify(row,buffer):
    assert row["raster"] == 4 and not row.get("error"), row.get("error")
    parts={p["ref"]:p for p in row["parts"]}
    assert len(parts)==len(row["parts"])==11+int(buffer)
    values={"R1":10000 if buffer else 100000,"R3":10000 if buffer else 100000,
            "R2":1000 if buffer else 10000,"R4":1000 if buffer else 9980,
            "Rs":20,"Rload":500,"Vin1":0,"Vin2":5,"VPOS":15,"VNEG":-15}
    for name,v in values.items():
        assert float(parts[name]["value"])==v
    nets={k:p["nets"] for k,p in parts.items()}
    plus,minus,neg,pos,out=nets["U1"]
    load=nets["Rs"][1]
    ground=nets["Rload"][1]
    assert ground=="GND"
    assert nets["VNEG"]==[neg,ground] and nets["VPOS"]==[pos,ground]
    assert nets["Rload"]==[load,ground] and nets["Rs"]==[out,load]
    assert nets["R2"]==[minus,out]
    assert nets["R1"]==[nets["Vin1"][0],minus] and nets["R3"]==[nets["Vin2"][0],plus]
    assert nets["Vin1"][1]==nets["Vin2"][1]==ground
    feedback=nets["R4"][1]
    assert nets["R4"][0]==plus
    if buffer:
        assert nets["U2"]==[load,feedback,neg,pos,feedback]
    else:
        assert feedback==load
    assert len(set(sum(nets.values(),[])))==9+int(buffer)
    for p in parts.values():
        if p["type"]=="amp":
            assert p["model"]=="OPA192" and p["pins"]==["IN+","IN−","VS−","VS+","OUT"]
    # Ideal linear dc equations, independent of the routing algorithm.
    v=values
    def residual(x):
        vin=(v["Vin2"]*v["R4"]+x*v["R3"])/(v["R3"]+v["R4"])
        vo=vin*(1+v["R2"]/v["R1"])
        return (vo-x)/v["Rs"]-x/v["Rload"]-(0 if buffer else (x-vin)/v["R4"])
    load_v=residual(0)/(residual(0)-residual(1))
    assert math.isclose(load_v,12.5,abs_tol=.03)
    print(row["file"],round(1000*load_v/v["Rload"],4),"mA ideal",row["jumpers"],"jumpers")

if __name__=="__main__":
    data={row["file"]:row for row in json.loads(Path(sys.argv[1]).read_text("utf8"))}
    for n in (436,441):
        verify(data[f"sboa{n}.pdf"],n==441)
