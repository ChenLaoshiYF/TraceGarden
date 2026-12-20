import AppKit
import Foundation

let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory:true)
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let dimension = size*scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:dimension, pixelsHigh:dimension,
            bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB,
            bytesPerRow:0, bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        let graphics = NSGraphicsContext(bitmapImageRep:bitmap)!
        NSGraphicsContext.current = graphics
        let ctx = graphics.cgContext
        ctx.scaleBy(x: CGFloat(dimension)/108, y: CGFloat(dimension)/108)
        NSColor(srgbRed:0.063,green:0.110,blue:0.153,alpha:1).setFill()
        NSBezierPath(roundedRect:NSRect(x:7,y:7,width:94,height:94),xRadius:21,yRadius:21).fill()
        ctx.translateBy(x:0,y:108)
        ctx.scaleBy(x:1,y:-1)
        let trace = NSColor(srgbRed:0.408,green:0.871,blue:0.820,alpha:1)
        ctx.setStrokeColor(trace.cgColor)
        ctx.setFillColor(trace.cgColor)
        ctx.setLineWidth(6.5)
        ctx.setLineCap(.round)
        ctx.move(to:CGPoint(x:27,y:73))
        ctx.addLine(to:CGPoint(x:27,y:48))
        ctx.addQuadCurve(to:CGPoint(x:48,y:27),control:CGPoint(x:27,y:27))
        ctx.addLine(to:CGPoint(x:81,y:27))
        ctx.addLine(to:CGPoint(x:81,y:54))
        ctx.addQuadCurve(to:CGPoint(x:54,y:81),control:CGPoint(x:81,y:81))
        ctx.addLine(to:CGPoint(x:38,y:81))
        ctx.addLine(to:CGPoint(x:66,y:53))
        ctx.addLine(to:CGPoint(x:66,y:41))
        ctx.move(to:CGPoint(x:41,y:65))
        ctx.addLine(to:CGPoint(x:41,y:52))
        ctx.addQuadCurve(to:CGPoint(x:51,y:41),control:CGPoint(x:41,y:41))
        ctx.strokePath()
        for x in [46,61] { ctx.fillEllipse(in:CGRect(x:CGFloat(x),y:36,width:10,height:10)) }
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(size)x\(size)" + (scale==1 ? "" : "@2x") + ".png"
        try bitmap.representation(using:.png,properties:[:])!.write(to:output.appendingPathComponent(filename))
    }
}
