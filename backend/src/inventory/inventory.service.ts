import { Injectable, NotFoundException } from '@nestjs/common';
import { ItemEntity, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

interface CreateItemDto {
  name: string;
  description: string;
  quantity: number;
  price: number;
}

interface UpdateItemDto {
  name?: string;
  description?: string;
  quantity?: number;
  price?: number;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly itemRepository: Repository<ItemEntity>
  ) {}

  async findAll(): Promise<ItemEntity[]> {
    return this.itemRepository.find();
  }

  async findOne(id: string): Promise<ItemEntity> {
    const item = await this.itemRepository.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Item with ID ${id} not found`);
    }
    return item;
  }

  async create(itemData: CreateItemDto): Promise<ItemEntity> {
    const newItem = this.itemRepository.create({
      id: uuidv4(),
      ...itemData,
    });
    return await this.itemRepository.save(newItem);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.itemRepository.delete(id);
  }

  async update(
    id: string,
    itemData: Partial<UpdateItemDto>
  ): Promise<ItemEntity> {
    const existingItem = await this.findOne(id);
    if (!existingItem) {
      throw new NotFoundException(`Item with ID ${id} not found`);
    }

    Object.assign(existingItem, itemData);
    return await this.itemRepository.save(existingItem);
  }
}
