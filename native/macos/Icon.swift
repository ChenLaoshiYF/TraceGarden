import AppKit
import Foundation

let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory:true)
let source = NSImage(contentsOfFile: CommandLine.arguments[2])!
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let dimension = size*scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:dimension, pixelsHigh:dimension,
            bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB,
            bytesPerRow:0, bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        let graphics = NSGraphicsContext(bitmapImageRep:bitmap)!
        NSGraphicsContext.current = graphics
        graphics.imageInterpolation = .high
        let edge = CGFloat(dimension)
        source.draw(in:NSRect(x:edge*0.06,y:edge*0.06,width:edge*0.88,height:edge*0.88))
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(size)x\(size)" + (scale==1 ? "" : "@2x") + ".png"
        try bitmap.representation(using:.png,properties:[:])!.write(to:output.appendingPathComponent(filename))
    }
}
