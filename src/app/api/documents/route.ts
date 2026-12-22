import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { Liveblocks } from "@liveblocks/node";
import { createBoardRoom } from "@/lib/boardRoomProtocol";
import { decodeYjsBase64, sanitizeClaimTitle } from "@/utils/collaboration/localDocSnapshot";

const liveblocks = new Liveblocks({ secret: process.env.LIVEBLOCKS_SECRET_KEY as string });
const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const MAX_ROOM_ID_LENGTH = 128;

function isBoardIncompatibleError(error: unknown): error is Error {
    return error instanceof Error && (
        /白板|画板|旧版|未完成的升级/.test(error.message) ||
        error.name === 'ValidationError'
    );
}

// 避免缓存
export const dynamic = 'force-dynamic'

export async function POST (request: NextRequest) {
    try {
        const { roomId, checkRoom, title, initialYjsUpdateBase64 } = await request.json()
        const session = await getServerSession(authOptions)
        if(!session || !session.user) {
            return NextResponse.json({success: false, error:"用户未登录"}, {status: 401})
        }
        const userId = session.user.id
        const normalizedRoomId = typeof roomId === 'string' ? roomId.trim() : ''
        if (!normalizedRoomId) {
            return NextResponse.json({ success: false, error: '房间编号无效' }, { status: 400 })
        }
        // 检查房间是否存在
        if (checkRoom) {
            const document = await prisma.document.findUnique({
                where: {
                    roomId: normalizedRoomId
                }
            })
            
            if (document) {
                return NextResponse.json({ 
                    success: true, 
                    data: document 
                })
            } else {
                return NextResponse.json(
                    { success: false, error: "房间不存在" }, 
                    { status: 404 }
                );
            }
        }
        
        if (normalizedRoomId.length > MAX_ROOM_ID_LENGTH || !ROOM_ID_PATTERN.test(normalizedRoomId)) {
            return NextResponse.json({ success: false, error: '房间编号格式无效' }, { status: 400 })
        }

        const resolvedTitle = sanitizeClaimTitle(title)
        let initialYjsUpdate: Uint8Array | undefined
        if (initialYjsUpdateBase64 !== undefined && initialYjsUpdateBase64 !== null) {
            try {
                initialYjsUpdate = decodeYjsBase64(initialYjsUpdateBase64)
            } catch (error) {
                return NextResponse.json(
                    {
                        success: false,
                        error: error instanceof Error ? error.message : '无效的文档同步快照',
                    },
                    { status: 400 },
                )
            }
        }

        // 创建新文档
        const existing = await prisma.document.findUnique({ where: { roomId: normalizedRoomId } })
        if (existing && existing.ownerId !== userId) {
            return NextResponse.json({ success: false, error: '房间已存在' }, { status: 409 })
        }
        let newDocument
        try {
            newDocument = await createBoardRoom(
                liveblocks,
                normalizedRoomId,
                userId,
                () => prisma.document.upsert({
                    where: { roomId: normalizedRoomId },
                    update: {},
                    create: {
                        title: resolvedTitle,
                        roomId: normalizedRoomId,
                        ownerId: userId,
                        isPublic: false
                    }
                }),
                { initialYjsUpdate }
            )
        } catch (error) {
            if (isBoardIncompatibleError(error)) {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'BOARD_DATA_INCOMPATIBLE',
                        error: error.message,
                    },
                    { status: 422 },
                )
            }
            throw error
        }
        return NextResponse.json({ 
            success: true, 
            data: newDocument 
        })
    } catch (error) {
        return NextResponse.json(
            { success: false, error: error instanceof Error ? error.message : '服务器错误' },
            { status: 500 }
        );
    }
}

export async function GET (request: NextRequest) {
    try {
        const session = await getServerSession(authOptions)
        if(!session) {
            return NextResponse.json({success: false, error:"用户未登录"}, {status: 401})
        }
        const userId = session.user.id
        const { searchParams } = new URL(request.url)
        const scope = searchParams.get('scope') ?? 'owner' // 'owner' / 'all'
        const where = scope === 'all' ? 
        {
          OR: [
            { ownerId: userId },
            { collaborators: { some: { userId } } },
            { viewers: { some: { userId } } },
          ],
        }
      : { ownerId: userId }
        const documents = await prisma.document.findMany({
            where,
            orderBy: { updatedAt: "desc" }
        })
        return NextResponse.json({ success: true, data: documents })
    }catch (err) {
        return NextResponse.json({success:false, error:err}, {status:500})
    }
}
